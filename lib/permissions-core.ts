import { cache } from 'react';

export type Modul =
  | 'haeuser'
  | 'wohnungen'
  | 'mieter'
  // Kontakte (GH-30): Personenverzeichnis. Externe Kontexte (OAuth/MCP) sperrt die Datenbank (check_permission).
  | 'kontakte'
  | 'zaehler'
  | 'finanzen'
  | 'betriebskosten'
  | 'dokumente'
  | 'aufgaben'
  | 'vorlagen'
  | 'organisation'
  | 'api_keys'
  // Abo und Rechnungen: nur 'ansehen' ist delegierbar, Verwalten bleibt dem Inhaber vorbehalten.
  | 'billing'
  // Kautionsmanagement (GH-6). Bewusst NUR hier und in den Rechte-Editoren der Organisation:
  // Agenten, API-Schlüssel, MCP und OAuth-Consent dürfen das Modul nie erhalten (R2);
  // die Datenbank (check_permission) sperrt diese Kontexte zusätzlich auch für Owner/Admin.
  | 'kautionen';

export type Aktion = 'ansehen' | 'erstellen' | 'bearbeiten' | 'loeschen' | 'verwalten';

/**
 * `code` in the body of an API answer 403 that stems from a failed permission check (see requireApiPermission), as
 * opposed to a 403 of something else in front of the route (proxy, firewall). Clients that treat "no right" as a
 * normal state (empty list instead of an error) rely on it.
 */
export const API_PERMISSION_DENIED_CODE = 'PERMISSION_DENIED';

/**
 * `code` in the body of an API answer 503 when the permission check itself failed (database timeout, failed lookup of
 * the organisation, failed read of the member override, exception), as opposed to PERMISSION_DENIED ("the right is missing"). Access stays denied in both
 * cases; the code only tells a client that a retry can help.
 */
export const API_PERMISSION_CHECK_FAILED_CODE = 'PERMISSION_CHECK_FAILED';

/** Fixed text of the 503 answer (no internal details of the failed lookup) */
export const API_PERMISSION_CHECK_FAILED_MESSAGE = 'Permission check failed';

/**
 * Result of a permission check:
 * - `allowed`: the right is granted.
 * - `denied`:  the right is missing (or there is no usable membership / no user).
 * - `error`:   the check itself failed (query error, exception), so there is NO decision. Callers must treat it like
 *              `denied` for access (fail-closed); the difference only serves the message and a possible retry.
 */
export type PermissionCheckResult = 'allowed' | 'denied' | 'error';

/**
 * Thrown by requireApiPermission when the check itself failed (result `error`). Access is denied, like for a missing
 * right. `message` is deliberately still 'Permission denied': the many routes that map that message to 403 (and do not
 * know this class yet) answer exactly as before; routes that handle it (apiPermissionErrorResponse) answer 503 with
 * API_PERMISSION_CHECK_FAILED_CODE instead.
 */
export class PermissionCheckError extends Error {
  constructor() {
    super('Permission denied');
    this.name = 'PermissionCheckError';
  }
}

/**
 * Rights of one member in one organisation as loaded from the database, before any module/action is evaluated.
 * Loading (loadMemberBase/loadMemberPolicies) and evaluating (evaluateMemberBase/evaluateMemberPolicies) are split so
 * that one request can load once and evaluate many module/action pairs. Query failures are kept as values (never
 * thrown), so the evaluation can answer `error` for exactly the pairs whose decision depends on the failed query, as
 * the former single-pass implementation did.
 */
export type MemberBase =
  | { kind: 'membership-error'; error: unknown }
  | { kind: 'exception'; error: unknown }
  | { kind: 'no-active-membership' }
  | { kind: 'full-access' }
  | {
      kind: 'restricted';
      mitgliedId: string;
      override: { data: any; error: unknown };
      memberPolicies: { data: any; error: unknown };
    };

export type MemberPolicies =
  | { kind: 'ok'; data: any }
  | { kind: 'query-error'; error: unknown }
  | { kind: 'exception'; error: unknown };

/** Step 1 (I/O): membership and, for a restricted member, override plus policy assignments. Never throws. */
export async function loadMemberBase(supabase: any, userId: string, orgId: string): Promise<MemberBase> {
  try {
    const { data: membership, error: memError } = await supabase
      .from('Organisation_Mitglieder')
      .select('id, rolle, status, Organisation(ist_versteckt, owner_id)')
      .eq('organisation_id', orgId)
      .eq('user_id', userId)
      .maybeSingle();

    if (memError) return { kind: 'membership-error', error: memError };
    if (!membership || membership.status !== 'aktiv') return { kind: 'no-active-membership' };

    // Bypass check if it is a personal/hidden organization owned by the user
    const org = membership.Organisation as any;
    if (org && org.ist_versteckt === true && org.owner_id === userId) return { kind: 'full-access' };

    // Owners and Admins have implicit full access to all modules and actions
    if (membership.rolle === 'owner' || membership.rolle === 'admin') return { kind: 'full-access' };

    const mitgliedId = membership.id;

    // Fetch overrides and policies in parallel to minimize round-trips
    const [overrideResult, memberPoliciesResult] = await Promise.all([
      supabase
        .from('Organisation_Mitglieder_Overrides')
        .select('berechtigungen')
        .eq('mitglied_id', mitgliedId)
        .maybeSingle(),
      supabase
        .from('Organisation_Mitglieder_Policies')
        .select('policy_id')
        .eq('mitglied_id', mitgliedId),
    ]);

    return {
      kind: 'restricted',
      mitgliedId,
      override: { data: overrideResult.data, error: overrideResult.error },
      memberPolicies: { data: memberPoliciesResult.data, error: memberPoliciesResult.error },
    };
  } catch (err) {
    return { kind: 'exception', error: err };
  }
}

/** Step 2 (I/O, only if needed): the policies assigned to the member. Never throws. */
export async function loadMemberPolicies(supabase: any, orgId: string, policyIds: unknown[]): Promise<MemberPolicies> {
  try {
    const { data, error } = await supabase
      .from('Organisation_Policies')
      .select('berechtigungen')
      .in('id', policyIds)
      .eq('organisation_id', orgId);
    if (error) return { kind: 'query-error', error };
    return { kind: 'ok', data };
  } catch (err) {
    return { kind: 'exception', error: err };
  }
}

/**
 * Pure evaluation of step 1. Returns a decision, or `needs-policies` (with the policy ids) when only the assigned
 * policies can decide. Logs failures with module and action, as before.
 */
export function evaluateMemberBase(
  base: MemberBase,
  modul: Modul,
  aktion: Aktion
): PermissionCheckResult | { needsPolicies: unknown[] } {
  try {
    switch (base.kind) {
      case 'membership-error':
        console.error(`Error fetching membership inside evaluatePermission for ${modul}:${aktion}:`, base.error);
        return 'error';
      case 'exception':
        console.error(`Exception inside evaluatePermission for ${modul}:${aktion}:`, base.error);
        return 'error';
      case 'no-active-membership':
        return 'denied';
      case 'full-access':
        return 'allowed';
      case 'restricted':
        break;
      default:
        return 'error';
    }

    const { data: override, error: overrideError } = base.override;
    const { data: memberPolicies, error: policiesError } = base.memberPolicies;

    // An override can take a right away that the policies grant (e.g. `module.wohnungen: []`). If its query failed we
    // cannot know whether such an override exists, so there is no decision: fail-closed instead of falling through to
    // the policies. No override row is not an error (maybeSingle yields data null, error null).
    if (overrideError) {
      console.error(`Error fetching member override inside evaluatePermission for ${modul}:${aktion}:`, overrideError);
      return 'error';
    }
    if (override && override.berechtigungen) {
      const overrideB = override.berechtigungen as any;
      if (overrideB.module && overrideB.module[modul] !== undefined) {
        const moduleOver = overrideB.module[modul];
        if (Array.isArray(moduleOver)) {
          return moduleOver.includes(aktion) ? 'allowed' : 'denied';
        } else if (typeof moduleOver === 'object' && moduleOver !== null) {
          return moduleOver[aktion] ? 'allowed' : 'denied';
        }
        // The module is present in the override but in no readable shape (null, string, number, ...). As in
        // check_permission (DB): a present module entry is authoritative, so an unreadable one denies and must not
        // fall back to the policies (that could grant a right the override meant to take away).
        console.error(`Unreadable member override for ${modul}:${aktion} (type ${moduleOver === null ? 'null' : typeof moduleOver}), denying`);
        return 'denied';
      }
    }

    if (policiesError) {
      console.error(`Error fetching member policies inside evaluatePermission for ${modul}:${aktion}:`, policiesError);
      return 'error';
    }
    if (!memberPolicies || memberPolicies.length === 0) {
      return 'denied';
    }

    return { needsPolicies: memberPolicies.map((mp: any) => mp.policy_id) };
  } catch (err) {
    console.error(`Exception inside evaluatePermission for ${modul}:${aktion}:`, err);
    return 'error';
  }
}

/** Pure evaluation of step 2: OR logic across all assigned policies. */
export function evaluateMemberPolicies(policies: MemberPolicies, modul: Modul, aktion: Aktion): PermissionCheckResult {
  try {
    if (policies.kind === 'query-error') {
      console.error(`Error fetching policies inside evaluatePermission for ${modul}:${aktion}:`, policies.error);
      return 'error';
    }
    if (policies.kind === 'exception') {
      console.error(`Exception inside evaluatePermission for ${modul}:${aktion}:`, policies.error);
      return 'error';
    }
    if (policies.kind !== 'ok') return 'error';
    if (!policies.data) return 'denied';

    for (const policy of policies.data) {
      const policyB = policy.berechtigungen as any;
      if (policyB && policyB.module && policyB.module[modul]) {
        const modulePol = policyB.module[modul];
        if (Array.isArray(modulePol)) {
          if (modulePol.includes(aktion)) return 'allowed';
        } else if (typeof modulePol === 'object' && modulePol !== null) {
          if (!!modulePol[aktion]) return 'allowed';
        }
      }
    }
    return 'denied';
  } catch (err) {
    console.error(`Exception inside evaluatePermission for ${modul}:${aktion}:`, err);
    return 'error';
  }
}

/**
 * Per-request memo of the loaded member rights, keyed by user and organisation.
 *
 * SECURITY: React `cache()` memoizes only inside one React Server Components render (its store lives in the render's
 * request); outside of it (Server Actions before rendering, Route Handlers, proxy.ts, tests) every call gets a fresh
 * slot, i.e. there is no memo at all. Nothing is ever shared between requests or users, and nothing is kept at module
 * level. Within one render all Supabase clients are built from the same request cookies, so the client of the first
 * caller is equivalent to the others; the key still contains user and organisation.
 */
type MemberAccessSlot = { key: string; base?: Promise<MemberBase>; policies?: Promise<MemberPolicies> };
const memberAccessSlot = cache((userId: string, orgId: string): MemberAccessSlot => ({ key: `${userId}:${orgId}` }));

/**
 * Same decision as evaluatePermission, but tells "the right is missing" apart from "the check failed".
 *
 * Wherever a query fails or throws, this returns `error`; every other path returns `allowed` or `denied`. This includes
 * the query of the member override: it can revoke a right, so a failed override query must not fall back to the
 * policies (the former implementation did, and could grant a right the override had taken away). The same holds for
 * an override whose entry for the module is unreadable: `denied`, as in the DB function check_permission.
 * So a failed read of the override table also shows up as `error` (503 in the API routes), not only the lookup of the
 * organisation or of the policies.
 *
 * Within one Server Components render the loaded rights are shared (memberAccessSlot), so ten checks cost the queries
 * of one; the policies are still only loaded when an override does not decide, exactly as in a single check.
 */
export async function evaluatePermissionResult(
  supabase: any,
  userId: string,
  orgId: string | null,
  modul: Modul,
  aktion: Aktion
): Promise<PermissionCheckResult> {
  if (!userId || !orgId) return 'denied';

  try {
    const slot = memberAccessSlot(userId, orgId);
    const base = await (slot.base ??= loadMemberBase(supabase, userId, orgId));
    const first = evaluateMemberBase(base, modul, aktion);
    if (typeof first === 'string') return first;

    const policies = await (slot.policies ??= loadMemberPolicies(supabase, orgId, first.needsPolicies));
    return evaluateMemberPolicies(policies, modul, aktion);
  } catch (err) {
    console.error(`Exception inside evaluatePermission for ${modul}:${aktion}:`, err);
    return 'error';
  }
}

/**
 * Direct evaluation of permission logic in TypeScript to handle both
 * canonical array format and legacy boolean key-value formats.
 * Fail-closed: only `allowed` is true; a missing right and a failed check are both false (use
 * evaluatePermissionResult to tell them apart).
 * Only depends on React `cache()` (a no-op outside a Server Components render), so it stays safe to use in proxy.ts.
 */
export async function evaluatePermission(
  supabase: any,
  userId: string,
  orgId: string | null,
  modul: Modul,
  aktion: Aktion
): Promise<boolean> {
  return (await evaluatePermissionResult(supabase, userId, orgId, modul, aktion)) === 'allowed';
}
