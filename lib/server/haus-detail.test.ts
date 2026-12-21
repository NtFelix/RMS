/** @jest-environment node */

import { hasPermission } from "@/lib/permissions";
import { requireAuthenticatedUser } from "@/lib/server/route-access";
import { checkTenantViewAccess } from "@/lib/tenant-view-access";
import { ladeHausDetail } from "./haus-detail";
import { ladeObjekteUebersicht, LEERE_OBJEKTE_UEBERSICHT } from "./objekte-uebersicht";

jest.mock("@/lib/server/route-access", () => ({ requireAuthenticatedUser: jest.fn() }));
jest.mock("@/lib/tenant-view-access", () => ({ checkTenantViewAccess: jest.fn() }));
jest.mock("@/lib/server/apartment-limit", () => ({
  getApartmentLimitState: jest.fn().mockResolvedValue({ userIsEligibleToAdd: true, apartmentLimit: 10, limitReason: "subscription" }),
  apartmentAddBlockedReason: jest.fn().mockReturnValue(""),
}));

const HAUS_ID = "d1000000-0000-0000-0000-000000000001";
const FREMDES_HAUS = "d1000000-0000-0000-0000-000000000002";

type Ergebnis = { data: unknown; error: unknown; count?: number };

/** Supabase-Attrappe: jede Abfrage ist eine Kette, die zum Ergebnis der Tabelle auflöst; `in`-Filter werden protokolliert. */
function supabaseMock({ rpc, tabellen }: { rpc: Ergebnis; tabellen: Record<string, Ergebnis> }) {
  const inFilter: { tabelle: string; spalte: string; werte: unknown[] }[] = [];
  const from = jest.fn((tabelle: string) => {
    const ergebnis = tabellen[tabelle] ?? { data: [], error: null };
    const kette: Record<string, unknown> = {};
    for (const methode of ["select", "eq", "order", "gte", "range"]) kette[methode] = () => kette;
    kette.in = (spalte: string, werte: unknown[]) => {
      inFilter.push({ tabelle, spalte, werte });
      return kette;
    };
    kette.maybeSingle = () => Promise.resolve(ergebnis);
    kette.then = (ok: (e: Ergebnis) => unknown, fehler: (e: unknown) => unknown) => Promise.resolve(ergebnis).then(ok, fehler);
    return kette;
  });
  return { client: { from, rpc: jest.fn().mockResolvedValue(rpc) }, from, inFilter };
}

const HAUS = { id: HAUS_ID, name: "Testhaus", strasse: "Musterweg 1", plz: 12345, ort: "Musterstadt", groesse: null };

function anmelden(mock: ReturnType<typeof supabaseMock>) {
  (requireAuthenticatedUser as jest.Mock).mockResolvedValue({ supabase: mock.client, user: { id: "u1" } });
}

afterEach(() => jest.restoreAllMocks());

describe("ladeHausDetail: Objekt-Umfang", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (hasPermission as jest.Mock).mockResolvedValue(true);
    (checkTenantViewAccess as jest.Mock).mockResolvedValue({ canViewTenants: false, permissionCheckFailed: false });
  });

  it("verweigert das Haus, wenn get_accessible_haeuser_ids fehlschlägt (fail-closed)", async () => {
    const mock = supabaseMock({
      rpc: { data: null, error: { message: "rpc kaputt" } },
      tabellen: { Haeuser: { data: HAUS, error: null } },
    });
    anmelden(mock);
    jest.spyOn(console, "error").mockImplementation(() => {});

    await expect(ladeHausDetail(HAUS_ID)).resolves.toEqual({ status: "nichtGefunden" });
    expect(mock.from).not.toHaveBeenCalled();
  });

  it("verweigert ein Haus außerhalb des Objekt-Umfangs", async () => {
    const mock = supabaseMock({ rpc: { data: [FREMDES_HAUS], error: null }, tabellen: { Haeuser: { data: HAUS, error: null } } });
    anmelden(mock);

    await expect(ladeHausDetail(HAUS_ID)).resolves.toEqual({ status: "nichtGefunden" });
    expect(mock.from).not.toHaveBeenCalled();
  });

  it("leitet ohne haeuser:ansehen auf keinZugriff", async () => {
    (hasPermission as jest.Mock).mockImplementation(async (modul: string, aktion: string) => !(modul === "haeuser" && aktion === "ansehen"));
    const mock = supabaseMock({ rpc: { data: null, error: null }, tabellen: {} });
    anmelden(mock);

    await expect(ladeHausDetail(HAUS_ID)).resolves.toEqual({ status: "keinZugriff" });
  });

  it("behandelt eine ungültige id als nicht gefunden, ohne die Datenbank zu fragen", async () => {
    const mock = supabaseMock({ rpc: { data: null, error: null }, tabellen: {} });
    anmelden(mock);

    await expect(ladeHausDetail("keine-uuid")).resolves.toEqual({ status: "nichtGefunden" });
    expect(mock.client.rpc).not.toHaveBeenCalled();
  });

  it("meldet einen Fehler statt lauter freier Wohnungen, wenn die Mieter nicht geladen werden können", async () => {
    const mock = supabaseMock({
      rpc: { data: null, error: null },
      tabellen: {
        Haeuser: { data: HAUS, error: null },
        Wohnungen: { data: [{ id: "w1", name: "EG", groesse: 50, miete: 500, haus_id: HAUS_ID }], error: null, count: 1 },
        Mieter: { data: null, error: { message: "timeout" } },
      },
    });
    anmelden(mock);
    jest.spyOn(console, "error").mockImplementation(() => {});

    await expect(ladeHausDetail(HAUS_ID)).resolves.toEqual({ status: "fehler" });
  });

  it("lädt ein Haus im Umfang und filtert die Hausauswahl auf diesen Umfang", async () => {
    const mock = supabaseMock({
      rpc: { data: [HAUS_ID], error: null },
      tabellen: {
        Haeuser: { data: HAUS, error: null },
        Wohnungen: { data: [{ id: "w1", name: "EG", groesse: 50, miete: 500, haus_id: HAUS_ID }], error: null, count: 1 },
        Mieter: { data: [{ wohnung_id: "w1", einzug: "2020-01-01", auszug: null }], error: null },
      },
    });
    anmelden(mock);

    const ergebnis = await ladeHausDetail(HAUS_ID);
    expect(ergebnis.status).toBe("ok");
    expect(mock.inFilter).toEqual(
      expect.arrayContaining([
        { tabelle: "Haeuser", spalte: "id", werte: [HAUS_ID] },
        { tabelle: "Wohnungen", spalte: "haus_id", werte: [HAUS_ID] },
      ]),
    );
    if (ergebnis.status !== "ok") return;
    // Ohne mieter:ansehen: Status ja, Name und Verlauf nein
    expect(ergebnis.detail.wohnungen[0]).toMatchObject({ status: "vermietet", mieterVerlauf: [] });
    expect(ergebnis.detail.wohnungen[0].mieter).toBeUndefined();
  });
});

describe("ladeObjekteUebersicht: Objekt-Umfang", () => {
  beforeEach(() => jest.clearAllMocks());

  it("liefert leere Zahlen statt ungefilterter, wenn get_accessible_haeuser_ids fehlschlägt (fail-closed)", async () => {
    const mock = supabaseMock({
      rpc: { data: null, error: { message: "rpc kaputt" } },
      tabellen: { Haeuser: { data: [{ id: FREMDES_HAUS, name: "Fremd" }], error: null } },
    });
    anmelden(mock);
    jest.spyOn(console, "error").mockImplementation(() => {});

    await expect(ladeObjekteUebersicht()).resolves.toEqual(LEERE_OBJEKTE_UEBERSICHT);
    expect(mock.from).not.toHaveBeenCalled();
  });

  it("zählt eine Wohnung nach einem Mieterwechsel als vermietet, auch wenn der ausgezogene Mieter zuerst kommt", async () => {
    const mock = supabaseMock({
      rpc: { data: null, error: null },
      tabellen: {
        Haeuser: { data: [{ id: HAUS_ID, name: "Testhaus" }], error: null },
        Wohnungen: {
          data: [
            { id: "w1", name: "EG", haus_id: HAUS_ID, groesse: 50, miete: 500 },
            { id: "w2", name: "OG", haus_id: HAUS_ID, groesse: 50, miete: 500 },
          ],
          error: null,
        },
        Mieter: {
          data: [
            { wohnung_id: "w1", einzug: "2015-01-01", auszug: "2019-12-31" },
            { wohnung_id: "w1", einzug: "2020-01-01", auszug: null },
            { wohnung_id: "w2", einzug: "2015-01-01", auszug: "2019-12-31" },
          ],
          error: null,
        },
      },
    });
    anmelden(mock);

    await expect(ladeObjekteUebersicht()).resolves.toMatchObject({ wohnungen: 2, freieWohnungen: 1 });
  });

  it("filtert Häuser und Wohnungen auf den Objekt-Umfang", async () => {
    const mock = supabaseMock({
      rpc: { data: [HAUS_ID], error: null },
      tabellen: { Haeuser: { data: [{ id: HAUS_ID, name: "Testhaus" }], error: null } },
    });
    anmelden(mock);

    const ergebnis = await ladeObjekteUebersicht();
    expect(ergebnis.haeuser).toBe(1);
    expect(mock.inFilter).toEqual([
      { tabelle: "Haeuser", spalte: "id", werte: [HAUS_ID] },
      { tabelle: "Wohnungen", spalte: "haus_id", werte: [HAUS_ID] },
    ]);
  });
});
