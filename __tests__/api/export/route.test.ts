/**
 * @jest-environment node
 */

/**
 * GET /api/export liefert ganze Tabellen und ist deshalb nur für Inhaber (owner) und Administratoren (admin) der
 * Organisation erlaubt, unabhängig von Modulrechten. Die Rolle entscheidet die Datenbankfunktion is_org_admin_or_owner;
 * sie ist hier als Fake nachgebaut. Alle Daten sind synthetische Platzhalter.
 */

import { GET } from '@/app/api/export/route';
import { createSupabaseServerClient } from '@/lib/supabase-server';
import { ensureAuth } from '@/lib/auth-utils';
import { AuthLookupError } from '@/lib/auth-errors';
import { checkPermission } from '@/lib/permissions';
import { generateZIP } from '@/lib/worker-client';
import { getAccessibleHaeuserIds, getAccessibleWohnungIds } from '@/lib/object-scope';

jest.mock('@/lib/supabase-server', () => ({ createSupabaseServerClient: jest.fn() }));
jest.mock('@/lib/auth-utils', () => ({ ensureAuth: jest.fn() }));
jest.mock('@/lib/worker-client', () => ({ generateZIP: jest.fn() }));
// The real role check (checkOrgAdminOrOwner) runs; module rights are stubbed to "everything allowed" so that a
// regular member holds every module right and only the role can make the difference.
jest.mock('@/lib/permissions', () => ({
  ...jest.requireActual('@/lib/permissions'),
  checkPermission: jest.fn().mockResolvedValue('allowed'),
  hasPermission: jest.fn().mockResolvedValue(true),
}));

type Rolle = 'owner' | 'admin' | 'mitglied';

const mockCreateClient = createSupabaseServerClient as jest.Mock;
const mockEnsureAuth = ensureAuth as jest.Mock;
const mockCheckPermission = checkPermission as jest.Mock;
const mockGenerateZIP = generateZIP as jest.Mock;
const mockHaeuserIds = getAccessibleHaeuserIds as jest.Mock;
const mockWohnungIds = getAccessibleWohnungIds as jest.Mock;

const from = jest.fn();
const rpc = jest.fn();
const getUser = jest.fn();

let tabellen: Record<string, Record<string, unknown>[]> = {};
let fehlerTabelle: string | null = null;
let maxRows = 1000;
let nachJederSeite: (tabelle: string) => void = () => {};
const selects: Record<string, string> = {};
const filter: [string, string, string[]][] = [];

/**
 * Fake of the database functions: current_organisation_id returns the active organisation (null = personal account),
 * is_org_admin_or_owner is true only for the roles owner and admin
 */
function setRole(rolle: Rolle, organisationId: string | null = 'org-1') {
  rpc.mockImplementation(async (name: string) => {
    if (name === 'current_organisation_id') return { data: organisationId, error: null };
    if (name === 'is_org_admin_or_owner') return { data: rolle === 'owner' || rolle === 'admin', error: null };
    return { data: null, error: { message: `unexpected rpc ${name}` } };
  });
}

beforeEach(() => {
  jest.resetAllMocks();
  filter.length = 0;
  jest.spyOn(console, 'error').mockImplementation();

  const supabase = { auth: { getUser }, rpc, from };
  getUser.mockResolvedValue({ data: { user: { id: 'user-1' } }, error: null });
  mockCreateClient.mockResolvedValue(supabase);
  mockEnsureAuth.mockResolvedValue({ supabase, user: { id: 'user-1' } });
  mockCheckPermission.mockResolvedValue('allowed');
  mockHaeuserIds.mockResolvedValue(null);
  mockWohnungIds.mockResolvedValue(null);
  // every table holds one synthetic row unless a test sets its own rows
  tabellen = {};
  fehlerTabelle = null;
  maxRows = 1000;
  nachJederSeite = () => {};
  from.mockImplementation((tabelle: string) => {
    let nachId = '';
    let limit = Infinity;
    const query: any = {
      select: (spalten: string) => {
        selects[tabelle] = spalten;
        return query;
      },
      in: (spalte: string, ids: string[]) => {
        filter.push([tabelle, spalte, ids]);
        return query;
      },
      order: () => query,
      gt: (_spalte: string, id: string) => {
        nachId = id;
        return query;
      },
      limit: (anzahl: number) => {
        limit = anzahl;
        return query;
      },
      then: (resolve: (v: unknown) => void) => {
        if (tabelle === fehlerTabelle) return resolve({ data: null, error: { message: 'column does not exist', code: '42703' } });
        // ids are assigned once, so they stay with their row when a test deletes another one
        tabellen[tabelle] ??= [{ name: 'Beispiel' }];
        tabellen[tabelle].forEach((zeile, i) => { zeile.id ??= String(i).padStart(6, '0'); });
        const zeilen = tabellen[tabelle].filter((zeile) => (zeile.id as string) > nachId);
        // like PostgREST: never more than max_rows, without any hint that rows are missing
        resolve({ data: zeilen.slice(0, Math.min(limit, maxRows)), error: null });
        nachJederSeite(tabelle);
      },
    };
    return query;
  });
  mockGenerateZIP.mockResolvedValue(new Response('zip-bytes', { status: 200 }));
  setRole('admin');
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('GET /api/export (nur Inhaber/Administratoren)', () => {
  it.each<Rolle>(['admin', 'owner'])('liefert dem Nutzer mit Rolle %s das ZIP', async (rolle) => {
    setRole(rolle);

    const res = await GET();

    expect(res.status).toBe(200);
    expect(rpc).toHaveBeenCalledWith('is_org_admin_or_owner');
    expect(from).toHaveBeenCalled();
    expect(mockGenerateZIP).toHaveBeenCalledTimes(1);
  });

  it('liefert dem Einzelkonto ohne Organisation das ZIP (kein Rollenabruf nötig)', async () => {
    setRole('mitglied', null);

    const res = await GET();

    expect(res.status).toBe(200);
    expect(rpc).not.toHaveBeenCalledWith('is_org_admin_or_owner');
    expect(mockGenerateZIP).toHaveBeenCalledTimes(1);
  });

  it('weist ein normales Mitglied mit allen Modulrechten mit 403 PERMISSION_DENIED ab und liest keine Tabelle', async () => {
    setRole('mitglied');

    const res = await GET();

    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: 'Permission denied', code: 'PERMISSION_DENIED' });
    expect(from).not.toHaveBeenCalled();
    expect(mockHaeuserIds).not.toHaveBeenCalled();
    expect(mockGenerateZIP).not.toHaveBeenCalled();
  });

  it('antwortet ohne Anmeldung mit 401, ohne Rolle oder Tabellen abzufragen', async () => {
    getUser.mockResolvedValue({ data: { user: null }, error: null });

    const res = await GET();

    expect(res.status).toBe(401);
    expect(rpc).not.toHaveBeenCalled();
    expect(from).not.toHaveBeenCalled();
    expect(mockGenerateZIP).not.toHaveBeenCalled();
  });

  it('antwortet mit 503 PERMISSION_CHECK_FAILED, wenn die Rollenabfrage einen Fehler liefert, und exportiert nichts', async () => {
    rpc.mockImplementation(async (name: string) =>
      name === 'is_org_admin_or_owner'
        ? { data: null, error: { message: 'rpc failed' } }
        : { data: 'org-1', error: null }
    );

    const res = await GET();

    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: 'Permission check failed', code: 'PERMISSION_CHECK_FAILED' });
    expect(from).not.toHaveBeenCalled();
    expect(mockHaeuserIds).not.toHaveBeenCalled();
    expect(mockGenerateZIP).not.toHaveBeenCalled();
  });

  it('antwortet mit 503, wenn die Rollenabfrage eine Exception wirft, und exportiert nichts', async () => {
    rpc.mockImplementation(async (name: string) => {
      if (name === 'is_org_admin_or_owner') throw new Error('network down');
      return { data: 'org-1', error: null };
    });

    const res = await GET();

    expect(res.status).toBe(503);
    expect(from).not.toHaveBeenCalled();
    expect(mockGenerateZIP).not.toHaveBeenCalled();
  });

  it('antwortet mit 503, wenn die Nutzerabfrage der Rollenprüfung technisch scheitert (kein Export)', async () => {
    mockEnsureAuth.mockRejectedValue(new AuthLookupError({ cause: new Error('auth service unreachable') }));

    const res = await GET();

    expect(res.status).toBe(503);
    expect(from).not.toHaveBeenCalled();
    expect(mockGenerateZIP).not.toHaveBeenCalled();
  });

  it('verlässt sich nicht auf Modulrechte: checkPermission entscheidet nichts', async () => {
    setRole('mitglied');
    mockCheckPermission.mockResolvedValue('allowed');

    const res = await GET();

    expect(res.status).toBe(403);
    expect(mockCheckPermission).not.toHaveBeenCalled();
  });
});

describe('GET /api/export (Vollständigkeit)', () => {
  const csvDaten = () => mockGenerateZIP.mock.calls[0][0] as Record<string, Record<string, unknown>[]>;

  it('exportiert alle Zeilen, auch wenn die Datenbank je Abfrage nur max_rows Zeilen liefert', async () => {
    tabellen.Finanzen = Array.from({ length: 2500 }, (_, i) => ({ name: `Buchung ${i}`, betrag: i }));
    // smaller than the page size of the route: a short page must not be mistaken for the last one
    maxRows = 400;

    const res = await GET();

    expect(res.status).toBe(200);
    expect(csvDaten().Finanzen).toHaveLength(2500);
    expect(new Set(csvDaten().Finanzen.map((zeile) => zeile.name)).size).toBe(2500);
  });

  it('überspringt keine Zeile, wenn während des Exports eine bereits gelesene gelöscht wird', async () => {
    maxRows = 2;
    tabellen.Finanzen = ['A', 'B', 'C', 'D', 'E'].map((name) => ({ name }));
    let geloescht = false;
    nachJederSeite = (tabelle) => {
      if (tabelle !== 'Finanzen' || geloescht) return;
      geloescht = true;
      tabellen.Finanzen.shift();
    };

    await GET();

    expect(csvDaten().Finanzen.map((zeile) => zeile.name)).toEqual(['A', 'B', 'C', 'D', 'E']);
    expect(csvDaten().Finanzen[0]).not.toHaveProperty('id');
  });

  it('bricht ab und nennt die Tabelle, statt ein unvollständiges ZIP zu liefern', async () => {
    fehlerTabelle = 'Nebenkosten';

    const res = await GET();

    expect(res.status).toBe(500);
    expect((await res.json()).error).toContain('Nebenkosten');
    expect(mockGenerateZIP).not.toHaveBeenCalled();
  });

  it('fragt bei Nebenkosten keine entfernten Spalten ab', async () => {
    await GET();

    expect(selects.Nebenkosten.split(',')).toEqual(expect.arrayContaining(['startdatum', 'enddatum', 'zaehlerkosten']));
    expect(selects.Nebenkosten).not.toMatch(/jahr|wasserkosten|wasserverbrauch/);
  });

  it('schreibt Listen und Objekte als JSON statt als "[object Object]"', async () => {
    tabellen.Mieter = [{ nebenkosten: [{ date: '2026-01-01', amount: '150' }], person: { vorname: 'Erika', nachname: 'Beispiel' } }];

    await GET();

    expect(csvDaten().Mieter[0]).toMatchObject({
      name: 'Erika Beispiel',
      nebenkosten: '[{"date":"2026-01-01","amount":"150"}]',
    });
  });

  it('entschärft Formeln in Texten, lässt negative Beträge aber unverändert', async () => {
    tabellen.Finanzen = [{ name: '=HYPERLINK("http://example.test")', betrag: -50.5, ist_einnahmen: false }];

    await GET();

    expect(csvDaten().Finanzen[0]).toMatchObject({
      name: `'=HYPERLINK("http://example.test")`,
      betrag: -50.5,
      ist_einnahmen: false,
    });
  });

  it('behält bei leeren Tabellen die Kopfzeile', async () => {
    tabellen.Aufgaben = [];

    await GET();

    expect(csvDaten().Aufgaben).toHaveLength(1);
    expect(Object.keys(csvDaten().Aufgaben[0])).toContain('beschreibung');
  });

  it('schränkt jede Tabelle mit Objektbezug auf die erlaubten Objekte ein', async () => {
    mockHaeuserIds.mockResolvedValue(['haus-1']);
    mockWohnungIds.mockResolvedValue(['wohnung-1']);
    tabellen.Mieter = [{ id: 'mieter-1' }];
    tabellen.Zaehler = [{ id: 'zaehler-1' }];

    await GET();

    expect(filter).toEqual(expect.arrayContaining([
      ['Haeuser', 'id', ['haus-1']],
      ['Wohnungen', 'haus_id', ['haus-1']],
      ['Nebenkosten', 'haeuser_id', ['haus-1']],
      ['Mieter', 'wohnung_id', ['wohnung-1']],
      ['Finanzen', 'wohnung_id', ['wohnung-1']],
      ['Zaehler', 'wohnung_id', ['wohnung-1']],
      ['Zaehler_Ablesungen', 'zaehler_id', ['zaehler-1']],
      ['Rechnungen', 'mieter_id', ['mieter-1']],
    ]));
  });

  it('liest ohne erlaubtes Haus keine Tabelle', async () => {
    mockHaeuserIds.mockResolvedValue([]);
    mockWohnungIds.mockResolvedValue([]);

    const res = await GET();

    expect(res.status).toBe(200);
    expect(from).not.toHaveBeenCalled();
  });
});
