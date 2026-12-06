/** @jest-environment node */

/**
 * Access context per request (Welle 3.1): auth, active organisation and member rights are loaded once per Server
 * Components render and shared by all checks of that render (layout gate, page, canViewKautionen).
 *
 * Proven here:
 * 1. Equivalence: for every actor x operation the result equals a frozen copy of the former implementation
 *    (reference below), inside one request scope (memo active) and outside of it (Server Actions: no memo).
 * 2. Negative control: a deliberately weakened reference (failed override query falls back to the policies) differs
 *    from the implementation, so the matrix is able to see such a change.
 * 3. Call count: Supabase calls of "gate + page" in one request, before (no memo) and after (memo).
 * 4. Isolation: nothing is shared between two requests or two users.
 *
 * React `cache()` is replaced by a memo bound to an explicit request scope, which is what React does on the server
 * (outside a render it does not memoize at all). Supabase and auth are fakes; all ids are synthetic.
 */

import type { Aktion, Modul, PermissionCheckResult } from '@/lib/permissions-core';
import { AuthLookupError, NOT_AUTHENTICATED_MESSAGE } from '@/lib/auth-errors';

// ---------- request scope (stand-in for React's per-render cache store) ----------
// Kept on globalThis: the jest.mock factory below is hoisted above every module-level declaration
type ScopeHolder = { mockRequestScope: Map<unknown, unknown> | null };
const scopeHolder = globalThis as unknown as ScopeHolder;
scopeHolder.mockRequestScope = null;
function runInRequest<T>(fn: () => Promise<T>): Promise<T> {
  const previous = scopeHolder.mockRequestScope;
  scopeHolder.mockRequestScope = new Map();
  return fn().finally(() => {
    scopeHolder.mockRequestScope = previous;
  });
}

jest.mock('react', () => {
  const actual = jest.requireActual('react');
  return {
    ...actual,
    cache: (fn: (...args: unknown[]) => unknown) =>
      (...args: unknown[]) => {
        const requestScope = (globalThis as unknown as { mockRequestScope: Map<unknown, unknown> | null }).mockRequestScope;
        if (!requestScope) return fn(...args); // outside a render: no memo (as in React)
        let node = requestScope.get(fn) as Map<unknown, unknown> | undefined;
        if (!node) requestScope.set(fn, (node = new Map()));
        for (const arg of args) {
          let next = node.get(arg) as Map<unknown, unknown> | undefined;
          if (!next) node.set(arg, (next = new Map()));
          node = next;
        }
        if (!node.has('__value')) node.set('__value', fn(...args));
        return node.get('__value');
      },
  };
});

jest.mock('@/lib/auth-utils', () => ({ ensureAuth: jest.fn() }));
jest.mock('@/lib/stripe-server', () => ({ getPlanDetails: jest.fn() }));
// jest.setup.js replaces @/lib/permissions with a mock; the real module is under test (also inside canViewKautionen)
jest.mock('@/lib/permissions', () => jest.requireActual('@/lib/permissions'));

import { ensureAuth } from '@/lib/auth-utils';
import { checkPermission, hasPermission, checkOrgAdminOrOwner } from '@/lib/permissions';
import { getSidebarUserData } from '@/lib/server/user-data';
import { canViewKautionen } from '@/lib/server/kautionen-recht';

const mockEnsureAuth = ensureAuth as jest.Mock;

const USER = 'user-1';
const OTHER_USER = 'user-2';
const ORG = 'org-1';
const MEMBER = 'member-1';
const QUERY_ERROR = { message: 'canceling statement due to statement timeout' };

const MODULES: Modul[] = ['haeuser', 'wohnungen', 'mieter', 'kontakte', 'zaehler', 'finanzen', 'betriebskosten', 'dokumente', 'aufgaben', 'vorlagen', 'organisation', 'api_keys', 'kautionen'];
const ACTIONS: Aktion[] = ['ansehen', 'erstellen', 'bearbeiten', 'loeschen', 'verwalten'];
const GATED = ['haeuser', 'wohnungen', 'mieter', 'finanzen', 'betriebskosten', 'aufgaben', 'dokumente', 'organisation', 'zaehler', 'kontakte'] as const;

// ---------- fake Supabase ----------
type Answer = { data: unknown; error: unknown; count?: number };
type Entry = Answer | (() => Promise<Answer>);
type Actor = {
  name: string;
  auth: 'ok' | 'not-signed-in' | 'lookup-error' | 'unexpected';
  userId?: string;
  org: { data: string | null; error: unknown } | 'throws';
  isAdmin?: Answer;
  tables: Partial<Record<string, Entry>>;
};

type Counter = { calls: string[] };

function fakeClient(actor: Actor, counter: Counter) {
  const answer = (table: string) => async (): Promise<Answer> => {
    counter.calls.push(`from:${table}`);
    const entry = actor.tables[table];
    if (table === 'Wohnungen' && !entry) return { data: null, error: null, count: 0 };
    if (!entry) return { data: null, error: null };
    return typeof entry === 'function' ? entry() : entry;
  };
  return {
    from: (table: string) => {
      const run = answer(table);
      const chain: Record<string, unknown> = {};
      for (const m of ['select', 'eq', 'in']) chain[m] = () => chain;
      chain.maybeSingle = run;
      chain.single = run;
      // like a Postgrest builder: every then() runs the request again
      chain.then = (res: (v: unknown) => unknown, rej: (e: unknown) => unknown) => run().then(res, rej);
      return chain;
    },
    rpc: (name: string) => {
      const run = async (): Promise<Answer> => {
        counter.calls.push(`rpc:${name}`);
        if (name === 'current_organisation_id') {
          if (actor.org === 'throws') throw new Error('network down');
          return actor.org;
        }
        if (name === 'is_org_admin_or_owner') return actor.isAdmin ?? { data: false, error: null };
        return { data: null, error: null };
      };
      return { then: (res: (v: unknown) => unknown, rej: (e: unknown) => unknown) => run().then(res, rej) };
    },
  };
}

/** ensureAuth: one auth roundtrip (getUser) per call and a new client per call, as the real one */
function installAuth(actor: Actor, counter: Counter) {
  mockEnsureAuth.mockImplementation(async () => {
    counter.calls.push('auth:getUser');
    if (actor.auth === 'not-signed-in') throw new Error(NOT_AUTHENTICATED_MESSAGE);
    if (actor.auth === 'lookup-error') throw new AuthLookupError();
    if (actor.auth === 'unexpected') throw new Error('cookies() failed');
    return { supabase: fakeClient(actor, counter), user: { id: actor.userId ?? USER } };
  });
}

// ---------- frozen reference: the implementation before Welle 3.1 (lib/permissions-core.ts, lib/permissions.ts) ----------
async function referenceEvaluate(supabase: any, userId: string, orgId: string | null, modul: Modul, aktion: Aktion, weakened = false): Promise<PermissionCheckResult> {
  if (!userId || !orgId) return 'denied';
  try {
    const { data: membership, error: memError } = await supabase.from('Organisation_Mitglieder').select('id, rolle, status, Organisation(ist_versteckt, owner_id)').eq('organisation_id', orgId).eq('user_id', userId).maybeSingle();
    if (memError) return 'error';
    if (!membership || membership.status !== 'aktiv') return 'denied';
    const org = membership.Organisation as any;
    if (org && org.ist_versteckt === true && org.owner_id === userId) return 'allowed';
    if (membership.rolle === 'owner' || membership.rolle === 'admin') return 'allowed';
    const [overrideResult, memberPoliciesResult] = await Promise.all([
      supabase.from('Organisation_Mitglieder_Overrides').select('berechtigungen').eq('mitglied_id', membership.id).maybeSingle(),
      supabase.from('Organisation_Mitglieder_Policies').select('policy_id').eq('mitglied_id', membership.id),
    ]);
    const { data: override, error: overrideError } = overrideResult;
    const { data: memberPolicies, error: policiesError } = memberPoliciesResult;
    if (overrideError && !weakened) return 'error';
    if (override && override.berechtigungen) {
      const overrideB = override.berechtigungen as any;
      if (overrideB.module && overrideB.module[modul] !== undefined) {
        const moduleOver = overrideB.module[modul];
        if (Array.isArray(moduleOver)) return moduleOver.includes(aktion) ? 'allowed' : 'denied';
        if (typeof moduleOver === 'object' && moduleOver !== null) return moduleOver[aktion] ? 'allowed' : 'denied';
        return 'denied';
      }
    }
    if (policiesError) return 'error';
    if (!memberPolicies || memberPolicies.length === 0) return 'denied';
    const { data: policies, error: policiesQueryError } = await supabase.from('Organisation_Policies').select('berechtigungen').in('id', memberPolicies.map((mp: any) => mp.policy_id)).eq('organisation_id', orgId);
    if (policiesQueryError) return 'error';
    if (!policies) return 'denied';
    for (const policy of policies) {
      const policyB = policy.berechtigungen as any;
      if (policyB && policyB.module && policyB.module[modul]) {
        const modulePol = policyB.module[modul];
        if (Array.isArray(modulePol)) { if (modulePol.includes(aktion)) return 'allowed'; }
        else if (typeof modulePol === 'object' && modulePol !== null) { if (modulePol[aktion]) return 'allowed'; }
      }
    }
    return 'denied';
  } catch {
    return 'error';
  }
}

async function referenceCheck(actor: Actor, modul: Modul, aktion: Aktion, weakened = false): Promise<PermissionCheckResult> {
  if (actor.auth === 'not-signed-in') return 'denied';
  if (actor.auth !== 'ok') return 'error';
  const supabase = fakeClient(actor, { calls: [] });
  try {
    const { data: orgId, error } = await supabase.rpc('current_organisation_id') as any;
    if (error) return 'error';
    if (!orgId) return 'allowed';
    return await referenceEvaluate(supabase, actor.userId ?? USER, orgId, modul, aktion, weakened);
  } catch {
    return 'error';
  }
}

async function referenceOrgAdmin(actor: Actor): Promise<PermissionCheckResult> {
  if (actor.auth === 'not-signed-in') return 'denied';
  if (actor.auth !== 'ok') return 'error';
  if (actor.org === 'throws') return 'error';
  if (actor.org.error) return 'error';
  if (!actor.org.data) return 'allowed';
  const a = actor.isAdmin ?? { data: false, error: null };
  if (a.error) return 'error';
  return a.data === true ? 'allowed' : 'denied';
}

// ---------- actors ----------
const member = (rolle: string, extra: Record<string, unknown> = {}): Answer => ({
  data: { id: MEMBER, rolle, status: 'aktiv', Organisation: { ist_versteckt: false, owner_id: 'someone-else' }, ...extra },
  error: null,
});
const withOrg = { data: ORG, error: null };
const assigned: Answer = { data: [{ policy_id: 'p1' }, { policy_id: 'p2' }], error: null };
const policiesArray: Answer = {
  data: [
    { berechtigungen: { module: { haeuser: ['ansehen', 'erstellen'], mieter: ['ansehen', 'bearbeiten'], kautionen: ['ansehen'] } } },
    { berechtigungen: { module: { finanzen: ['ansehen'], wohnungen: ['ansehen', 'loeschen'] } } },
  ],
  error: null,
};
const policiesObject: Answer = {
  data: [{ berechtigungen: { module: { haeuser: { ansehen: true, erstellen: false }, dokumente: { ansehen: true, loeschen: true } } } }],
  error: null,
};
const throws = (): Entry => async () => {
  throw new Error('network down');
};

const ACTORS: Actor[] = [
  { name: 'owner', auth: 'ok', org: withOrg, isAdmin: { data: true, error: null }, tables: { Organisation_Mitglieder: member('owner') } },
  { name: 'admin', auth: 'ok', org: withOrg, isAdmin: { data: true, error: null }, tables: { Organisation_Mitglieder: member('admin') } },
  { name: 'owner of the hidden personal organisation', auth: 'ok', org: withOrg, tables: { Organisation_Mitglieder: member('member', { Organisation: { ist_versteckt: true, owner_id: USER } }), Organisation: { data: { ist_versteckt: true }, error: null } } },
  { name: 'member with policies (array)', auth: 'ok', org: withOrg, tables: { Organisation_Mitglieder: member('member'), Organisation_Mitglieder_Policies: assigned, Organisation_Policies: policiesArray } },
  { name: 'member with policies (object format)', auth: 'ok', org: withOrg, tables: { Organisation_Mitglieder: member('member'), Organisation_Mitglieder_Policies: assigned, Organisation_Policies: policiesObject } },
  { name: 'member whose override revokes and grants (array)', auth: 'ok', org: withOrg, tables: { Organisation_Mitglieder: member('member'), Organisation_Mitglieder_Overrides: { data: { berechtigungen: { module: { haeuser: [], zaehler: ['ansehen'] } } }, error: null }, Organisation_Mitglieder_Policies: assigned, Organisation_Policies: policiesArray } },
  { name: 'member with override (object format)', auth: 'ok', org: withOrg, tables: { Organisation_Mitglieder: member('member'), Organisation_Mitglieder_Overrides: { data: { berechtigungen: { module: { mieter: { ansehen: false, loeschen: true } } } }, error: null }, Organisation_Mitglieder_Policies: assigned, Organisation_Policies: policiesArray } },
  { name: 'member with an unreadable override entry', auth: 'ok', org: withOrg, tables: { Organisation_Mitglieder: member('member'), Organisation_Mitglieder_Overrides: { data: { berechtigungen: { module: { mieter: null, finanzen: 'all' } } }, error: null }, Organisation_Mitglieder_Policies: assigned, Organisation_Policies: policiesArray } },
  { name: 'member without policies', auth: 'ok', org: withOrg, tables: { Organisation_Mitglieder: member('member'), Organisation_Mitglieder_Policies: { data: [], error: null } } },
  { name: 'inactive member', auth: 'ok', org: withOrg, tables: { Organisation_Mitglieder: member('owner', { status: 'eingeladen' }) } },
  { name: 'no membership in the active organisation', auth: 'ok', org: withOrg, tables: {} },
  { name: 'personal account (no active organisation)', auth: 'ok', org: { data: null, error: null }, tables: {} },
  { name: 'not signed in', auth: 'not-signed-in', org: withOrg, tables: {} },
  { name: 'auth lookup fails (AuthLookupError)', auth: 'lookup-error', org: withOrg, tables: {} },
  { name: 'auth throws unexpectedly', auth: 'unexpected', org: withOrg, tables: {} },
  { name: 'organisation lookup fails', auth: 'ok', org: { data: null, error: QUERY_ERROR }, tables: { Organisation_Mitglieder: member('owner') } },
  { name: 'organisation lookup throws', auth: 'ok', org: 'throws', tables: { Organisation_Mitglieder: member('owner') } },
  { name: 'membership query fails', auth: 'ok', org: withOrg, tables: { Organisation_Mitglieder: { data: null, error: QUERY_ERROR } } },
  { name: 'membership query throws', auth: 'ok', org: withOrg, tables: { Organisation_Mitglieder: throws() } },
  { name: 'override query fails although policies grant', auth: 'ok', org: withOrg, tables: { Organisation_Mitglieder: member('member'), Organisation_Mitglieder_Overrides: { data: null, error: QUERY_ERROR }, Organisation_Mitglieder_Policies: assigned, Organisation_Policies: policiesArray } },
  { name: 'override query throws although policies grant', auth: 'ok', org: withOrg, tables: { Organisation_Mitglieder: member('member'), Organisation_Mitglieder_Overrides: throws(), Organisation_Mitglieder_Policies: assigned, Organisation_Policies: policiesArray } },
  { name: 'member policies query fails (override decides some modules)', auth: 'ok', org: withOrg, tables: { Organisation_Mitglieder: member('member'), Organisation_Mitglieder_Overrides: { data: { berechtigungen: { module: { haeuser: ['ansehen'] } } }, error: null }, Organisation_Mitglieder_Policies: { data: null, error: QUERY_ERROR } } },
  { name: 'policies query fails (override decides some modules)', auth: 'ok', org: withOrg, tables: { Organisation_Mitglieder: member('member'), Organisation_Mitglieder_Overrides: { data: { berechtigungen: { module: { haeuser: ['ansehen'] } } }, error: null }, Organisation_Mitglieder_Policies: assigned, Organisation_Policies: { data: null, error: QUERY_ERROR } } },
  { name: 'policies query throws', auth: 'ok', org: withOrg, tables: { Organisation_Mitglieder: member('member'), Organisation_Mitglieder_Policies: assigned, Organisation_Policies: throws() } },
  { name: 'org admin rpc fails', auth: 'ok', org: withOrg, isAdmin: { data: null, error: QUERY_ERROR }, tables: { Organisation_Mitglieder: member('member'), Organisation_Mitglieder_Policies: assigned, Organisation_Policies: policiesArray } },
];

const OPERATIONS = MODULES.flatMap((modul) => ACTIONS.map((aktion) => ({ modul, aktion })));

/** Runs every operation the way one page render would (all checks inside the same request) */
async function runAll(actor: Actor) {
  const counter: Counter = { calls: [] };
  installAuth(actor, counter);
  const results = await Promise.all(OPERATIONS.map(({ modul, aktion }) => checkPermission(modul, aktion)));
  const booleans = await Promise.all(OPERATIONS.map(({ modul, aktion }) => hasPermission(modul, aktion)));
  const orgAdmin = await checkOrgAdminOrOwner();
  return { results, booleans, orgAdmin, counter };
}

describe('access context per request: equivalence matrix (actor x operation)', () => {
  beforeEach(() => {
    jest.spyOn(console, 'error').mockImplementation();
    jest.spyOn(console, 'warn').mockImplementation();
  });
  afterEach(() => {
    jest.restoreAllMocks();
    mockEnsureAuth.mockReset();
  });

  it.each(ACTORS.map((a) => [a.name, a] as const))('%s: same result as the former implementation, inside and outside a request', async (_name, actor) => {
    const expected = await Promise.all(OPERATIONS.map(({ modul, aktion }) => referenceCheck(actor, modul, aktion)));
    const expectedOrgAdmin = await referenceOrgAdmin(actor);

    const inRequest = await runInRequest(() => runAll(actor));
    const outside = await runAll(actor); // Server Actions / Route Handlers: no memo

    for (const run of [inRequest, outside]) {
      expect(run.results).toEqual(expected);
      expect(run.booleans).toEqual(expected.map((r) => r === 'allowed')); // fail-closed: error and denied are false
      expect(run.orgAdmin).toBe(expectedOrgAdmin);
    }
  });

  it.each(ACTORS.filter((a) => a.auth === 'ok').map((a) => [a.name, a] as const))('%s: sidebar module filter equals the former one', async (_name, actor) => {
    const counter: Counter = { calls: [] };
    const load = () => runInRequest(() => getSidebarUserData(fakeClient(actor, counter) as any, { id: USER } as any, { stripe_subscription_status: 'active', stripe_price_id: null }));
    if (actor.org === 'throws') {
      // unchanged: a thrown organisation lookup lets the sidebar data (and with it the gate) fail
      await expect(load()).rejects.toThrow('network down');
      return;
    }
    const sidebar = await load();

    const orgId = (actor.org as { data: string | null }).data;
    let expected: Set<string> | null = null;
    if (orgId) {
      const refs = await Promise.all(GATED.map((m) => referenceEvaluate(fakeClient(actor, { calls: [] }), USER, orgId, m, 'ansehen')));
      const hidden = (actor.tables.Organisation as Answer | undefined)?.data as { ist_versteckt?: boolean } | undefined;
      if (!refs.every((r) => r === 'allowed') && !hidden?.ist_versteckt) expected = new Set(GATED.filter((_, i) => refs[i] === 'allowed'));
    }
    expect(sidebar.modulePermissions).toEqual(expected);
  });

  it('negative control: a weakened reference (failed override query falls back to the policies) differs from the implementation', async () => {
    let differences = 0;
    for (const actor of ACTORS) {
      const actual = await runInRequest(() => runAll(actor));
      const weakened = await Promise.all(OPERATIONS.map(({ modul, aktion }) => referenceCheck(actor, modul, aktion, true)));
      differences += weakened.filter((r, i) => r !== actual.results[i]).length;
    }
    expect(differences).toBeGreaterThan(0);
  });
});

describe('access context per request: Supabase calls and isolation', () => {
  beforeEach(() => {
    jest.spyOn(console, 'error').mockImplementation();
  });
  afterEach(() => {
    jest.restoreAllMocks();
    mockEnsureAuth.mockReset();
  });

  const restricted = ACTORS.find((a) => a.name === 'member with policies (array)')!;
  const owner = ACTORS.find((a) => a.name === 'owner')!;

  /** Layout gate (sidebar data + canViewKautionen) and the /mieter page (4 checks + canViewKautionen) of one request */
  async function gateAndPage(actor: Actor, counter: Counter) {
    installAuth(actor, counter);
    const gateClient = fakeClient(actor, counter); // client of requireActiveSubscription (header path, no getUser)
    await Promise.all([
      getSidebarUserData(gateClient as any, { id: actor.userId ?? USER } as any, { stripe_subscription_status: 'active', stripe_price_id: null }),
      canViewKautionen(),
    ]);
    await Promise.all([
      hasPermission('mieter', 'ansehen'),
      hasPermission('mieter', 'erstellen'),
      hasPermission('mieter', 'bearbeiten'),
      hasPermission('mieter', 'loeschen'),
      canViewKautionen(),
    ]);
  }

  it.each([
    ['restricted member', restricted, 9],
    ['owner', owner, 6],
  ] as const)('%s: gate + page of one request stay within the call budget (auth + rpc + queries)', async (_name, actor, max) => {
    const before: Counter = { calls: [] };
    await gateAndPage(actor, before); // no memo = behaviour of the former code (every check loads again)

    const after: Counter = { calls: [] };
    await runInRequest(() => gateAndPage(actor, after));

    console.info(`[Welle 3.1] ${_name}: Supabase calls gate+page before=${before.calls.length} after=${after.calls.length}`, summarize(after.calls));
    expect(after.calls.length).toBeLessThanOrEqual(max);
    expect(after.calls.length).toBeLessThan(before.calls.length);
    expect(after.calls.filter((c) => c === 'auth:getUser')).toHaveLength(1);
    expect(after.calls.filter((c) => c === 'from:Organisation_Mitglieder')).toHaveLength(1);
  });

  it('two requests share nothing: the second request loads again', async () => {
    const counter: Counter = { calls: [] };
    installAuth(restricted, counter);
    await runInRequest(() => hasPermission('mieter', 'ansehen'));
    const first = counter.calls.length;
    await runInRequest(() => hasPermission('mieter', 'ansehen'));
    expect(counter.calls.length).toBe(first * 2);
  });

  it('a right revoked between two requests is seen by the next request', async () => {
    const actor: Actor = { ...restricted, tables: { ...restricted.tables } };
    installAuth(actor, { calls: [] });
    expect(await runInRequest(() => checkPermission('mieter', 'ansehen'))).toBe('allowed');
    actor.tables.Organisation_Mitglieder_Overrides = { data: { berechtigungen: { module: { mieter: [] } } }, error: null };
    expect(await runInRequest(() => checkPermission('mieter', 'ansehen'))).toBe('denied');
  });

  it('two users in one scope do not see each other\'s rights (member rights are keyed by user and organisation)', async () => {
    const counter: Counter = { calls: [] };
    const results = await runInRequest(async () => {
      installAuth(owner, counter);
      const a = await checkPermission('finanzen', 'loeschen');
      // A second user: new auth memo is not possible inside one real request, so this only exercises the core key
      const { evaluatePermissionResult } = jest.requireActual('@/lib/permissions-core') as typeof import('@/lib/permissions-core');
      const b = await evaluatePermissionResult(fakeClient({ ...restricted, userId: OTHER_USER }, counter), OTHER_USER, ORG, 'finanzen', 'loeschen');
      return [a, b];
    });
    expect(results).toEqual(['allowed', 'denied']);
  });

  it('a failed check stays fail-closed for every check of the request and is not reused by the next request', async () => {
    const actor: Actor = { ...restricted, tables: { ...restricted.tables, Organisation_Mitglieder: { data: null, error: QUERY_ERROR } } };
    installAuth(actor, { calls: [] });
    const failing = await runInRequest(() => Promise.all([checkPermission('mieter', 'ansehen'), hasPermission('haeuser', 'ansehen')]));
    expect(failing).toEqual(['error', false]);

    actor.tables.Organisation_Mitglieder = member('member');
    expect(await runInRequest(() => checkPermission('mieter', 'ansehen'))).toBe('allowed');
  });
});

function summarize(calls: string[]) {
  return calls.reduce<Record<string, number>>((acc, c) => ({ ...acc, [c]: (acc[c] ?? 0) + 1 }), {});
}
