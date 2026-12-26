/** @jest-environment node */

/**
 * Tests for the room actions (GH-33).
 *
 * `jest.setup.js` mocks `@/lib/permissions` (always `true`), `@/lib/object-scope` and `@/lib/auth-utils` globally; the negative
 * cases override them. The calculation `berechneZimmerVorschlag` is NOT mocked: the accept action is tested with the real function
 * and a synthetic flat share (70 m²: Zimmer A 30, Zimmer B 10, kitchen 12, bath 8, hall 10). All IDs, names and areas are synthetic.
 */

import { revalidatePath } from "next/cache";
import { ensureAuth } from "@/lib/auth-utils";
import { hasPermission } from "@/lib/permissions";
import { getAccessibleWohnungIds } from "@/lib/object-scope";
import { logAction } from "@/lib/logging-middleware";
import {
  zimmerLoeschenAction,
  zimmerSpeichernAction,
  zimmerUebersichtLadenAction,
  zimmerVorschlagUebernehmenAction,
  zimmerZuordnenAction,
  zuordnungAendernAction,
  zuordnungEntfernenAction,
} from "@/app/zimmer-actions";

jest.mock("next/cache", () => ({ revalidatePath: jest.fn() }));
jest.mock("@/lib/logging-middleware", () => ({ logAction: jest.fn() }));

const WOHNUNG_ID = "66666666-6666-4666-8666-666666666666";
const ZIMMER_A = "a1111111-1111-4111-8111-111111111111";
const ZIMMER_B = "a2222222-2222-4222-8222-222222222222";
const KUECHE = "a3333333-3333-4333-8333-333333333333";
const BAD = "a4444444-4444-4444-8444-444444444444";
const FLUR = "a5555555-5555-4555-8555-555555555555";
const MV_A = "b1111111-1111-4111-8111-111111111111";
const MV_B = "b2222222-2222-4222-8222-222222222222";
const ZUORDNUNG_A = "c1111111-1111-4111-8111-111111111111";
const ZUORDNUNG_B = "c2222222-2222-4222-8222-222222222222";
const ANDERE_WOHNUNG_ID = "77777777-7777-4777-8777-777777777777";

const mockHasPermission = hasPermission as jest.Mock;
const mockWohnungIds = getAccessibleWohnungIds as jest.Mock;
const mockEnsureAuth = ensureAuth as jest.Mock;
const mockLogAction = logAction as jest.Mock;
const mockRevalidatePath = revalidatePath as jest.Mock;

type Antwort = { data: unknown; error: unknown };
interface Aufruf {
  table: string;
  op: string;
  schritte: { methode: string; args: unknown[] }[];
}

/** Result per `"<Tabelle>.<select|insert|update|delete>"`; `maybeSingle` uses the same key. */
let ergebnisse: Record<string, Antwort> = {};
let aufrufe: Aufruf[] = [];
const mockRpc = jest.fn();
const mockFrom = jest.fn();

/** Chainable query builder that records every step and answers by table and operation (awaiting it or `maybeSingle`). */
function baueQuery(table: string) {
  const aufruf: Aufruf = { table, op: "select", schritte: [] };
  aufrufe.push(aufruf);
  const antwort = (): Antwort => ergebnisse[`${table}.${aufruf.op}`] ?? { data: [], error: null };
  const query: Record<string, unknown> = new Proxy(
    {},
    {
      get(_ziel, eigenschaft) {
        if (eigenschaft === "then") return (resolve: (wert: Antwort) => unknown, reject: (grund: unknown) => unknown) => Promise.resolve(antwort()).then(resolve, reject);
        if (eigenschaft === "maybeSingle") return async () => antwort();
        return (...args: unknown[]) => {
          const methode = String(eigenschaft);
          aufruf.schritte.push({ methode, args });
          if (["insert", "update", "delete"].includes(methode)) aufruf.op = methode;
          return query;
        };
      },
    }
  );
  return query;
}

const mockSupabase = { from: (table: string) => (mockFrom(table), baueQuery(table)), rpc: (name: string, args: unknown) => mockRpc(name, args) };

const aufrufeVon = (table: string, op?: string) => aufrufe.filter((aufruf) => aufruf.table === table && (op === undefined || aufruf.op === op));
const schritt = (aufruf: Aufruf, methode: string) => aufruf.schritte.filter((eintrag) => eintrag.methode === methode).map((eintrag) => eintrag.args);
const fehlercode = (result: { success: boolean; error?: { code: string } }) => (result.success ? undefined : result.error?.code);

/** Synthetic flat share, 70 m²: Zimmer A 30, Zimmer B 10, kitchen 12, bath 8, hall 10. A and B are let to one tenancy each. */
function wgDaten() {
  ergebnisse = {
    "Wohnungen.select": { data: { id: WOHNUNG_ID, groesse: 70 }, error: null },
    "Wohnungen_Zimmer.select": {
      data: [
        { id: ZIMMER_A, name: "Zimmer A", flaeche: "30.00", typ: "einzeln" },
        { id: ZIMMER_B, name: "Zimmer B", flaeche: 10, typ: "einzeln" },
        { id: KUECHE, name: "Küche", flaeche: 12, typ: "gemeinschaft" },
        { id: BAD, name: "Bad", flaeche: 8, typ: "gemeinschaft" },
        { id: FLUR, name: "Flur", flaeche: 10, typ: "gemeinschaft" },
      ],
      error: null,
    },
    "Wohnungen_Zimmer_Zuordnungen.select": {
      data: [
        { id: ZUORDNUNG_A, zimmer_id: ZIMMER_A, mietverhaeltnis_id: MV_A, gueltig_ab: "2024-01-01", gueltig_bis: null },
        { id: ZUORDNUNG_B, zimmer_id: ZIMMER_B, mietverhaeltnis_id: MV_B, gueltig_ab: "2024-01-01", gueltig_bis: null },
      ],
      error: null,
    },
    "Mieter_Mietverhaeltnisse.select": {
      data: [
        { id: MV_A, flaeche: null, vertragsbeginn: "2024-01-01", vertragsende: null },
        { id: MV_B, flaeche: "25.00", vertragsbeginn: "2024-01-01", vertragsende: null },
      ],
      error: null,
    },
    "Mieter.select": {
      data: [
        { mietverhaeltnis_id: MV_A, auszug: null, person: { vorname: "Alex", nachname: "Muster" } },
        { mietverhaeltnis_id: MV_B, auszug: null, person: [{ vorname: "Bea", nachname: "Beispiel" }] },
      ],
      error: null,
    },
  };
}

beforeEach(() => {
  jest.clearAllMocks();
  aufrufe = [];
  ergebnisse = {};
  mockEnsureAuth.mockResolvedValue({ user: { id: "user-1" }, supabase: mockSupabase });
  mockHasPermission.mockResolvedValue(true);
  mockWohnungIds.mockResolvedValue(null);
  mockRpc.mockResolvedValue({ data: 2, error: null });
  wgDaten();
});

function verweigere(...rechte: [string, string][]) {
  mockHasPermission.mockImplementation(async (modul: string, aktion: string) => !rechte.some(([m, a]) => m === modul && a === aktion));
}

// ---------------------------------------------------------------------------

describe("sign-in, module rights and object scope", () => {
  it("returns ZI005 without any database access when not signed in", async () => {
    mockEnsureAuth.mockRejectedValue(new Error("Nicht authentifiziert"));
    expect(fehlercode(await zimmerUebersichtLadenAction(WOHNUNG_ID))).toBe("ZI005");
    expect(fehlercode(await zimmerSpeichernAction({ wohnungId: WOHNUNG_ID, zimmerId: null, name: "A", flaeche: 10, typ: "einzeln" }))).toBe("ZI005");
    expect(fehlercode(await zuordnungEntfernenAction({ zuordnungId: ZUORDNUNG_A }))).toBe("ZI005");
    expect(mockFrom).not.toHaveBeenCalled();
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it("returns the fallback (not ZI005) when sign-in fails for another reason", async () => {
    mockEnsureAuth.mockRejectedValue(new Error("Verbindung abgebrochen"));
    const result = await zimmerUebersichtLadenAction(WOHNUNG_ID);
    expect(fehlercode(result)).toBe("UNBEKANNT");
    expect(mockLogAction).toHaveBeenCalledWith("zimmerUebersichtLaden", "error", { code: "AUTH_UNAVAILABLE" });
  });

  it("reading needs wohnungen ansehen: 42501 without a database call", async () => {
    verweigere(["wohnungen", "ansehen"]);
    const result = await zimmerUebersichtLadenAction(WOHNUNG_ID);
    expect(fehlercode(result)).toBe("42501");
    expect(mockFrom).not.toHaveBeenCalled();
  });

  it.each([
    ["wohnungen", "ansehen"],
    ["wohnungen", "bearbeiten"],
  ] as [string, string][])("room writes need %s %s", async (modul, aktion) => {
    verweigere([modul, aktion]);
    const eingabe = { wohnungId: WOHNUNG_ID, zimmerId: null, name: "Zimmer C", flaeche: 12, typ: "einzeln" as const };
    expect(fehlercode(await zimmerSpeichernAction(eingabe))).toBe("42501");
    expect(fehlercode(await zimmerLoeschenAction({ wohnungId: WOHNUNG_ID, zimmerId: ZIMMER_A }))).toBe("42501");
    expect(mockFrom).not.toHaveBeenCalled();
    expect(mockRevalidatePath).not.toHaveBeenCalled();
  });

  it.each([
    ["mieter", "ansehen"],
    ["mieter", "bearbeiten"],
  ] as [string, string][])("assignment writes need %s %s", async (modul, aktion) => {
    verweigere([modul, aktion]);
    const zuordnen = { wohnungId: WOHNUNG_ID, zimmerId: ZIMMER_A, mietverhaeltnisId: MV_A, gueltigAb: "2025-01-01", gueltigBis: null };
    expect(fehlercode(await zimmerZuordnenAction(zuordnen))).toBe("42501");
    expect(fehlercode(await zuordnungAendernAction({ zuordnungId: ZUORDNUNG_A, gueltigAb: "2025-01-01", gueltigBis: null }))).toBe("42501");
    expect(fehlercode(await zuordnungEntfernenAction({ zuordnungId: ZUORDNUNG_A }))).toBe("42501");
    expect(mockFrom).not.toHaveBeenCalled();
  });

  it.each([
    ["wohnungen", "ansehen"],
    ["mieter", "ansehen"],
    ["mieter", "bearbeiten"],
  ] as [string, string][])("accepting a suggestion needs %s %s: no database call, no RPC", async (modul, aktion) => {
    verweigere([modul, aktion]);
    const result = await zimmerVorschlagUebernehmenAction(uebernehmenEingabe());
    expect(fehlercode(result)).toBe("42501");
    expect(mockFrom).not.toHaveBeenCalled();
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it("refuses an apartment outside the house scope with 42501 before any query", async () => {
    mockWohnungIds.mockResolvedValue([ANDERE_WOHNUNG_ID]);
    expect(fehlercode(await zimmerUebersichtLadenAction(WOHNUNG_ID))).toBe("42501");
    expect(fehlercode(await zimmerSpeichernAction({ wohnungId: WOHNUNG_ID, zimmerId: null, name: "A", flaeche: 10, typ: "einzeln" }))).toBe("42501");
    expect(fehlercode(await zimmerLoeschenAction({ wohnungId: WOHNUNG_ID, zimmerId: ZIMMER_A }))).toBe("42501");
    expect(fehlercode(await zimmerZuordnenAction({ wohnungId: WOHNUNG_ID, zimmerId: ZIMMER_A, mietverhaeltnisId: MV_A, gueltigAb: "2025-01-01", gueltigBis: null }))).toBe("42501");
    expect(fehlercode(await zimmerVorschlagUebernehmenAction(uebernehmenEingabe()))).toBe("42501");
    expect(mockFrom).not.toHaveBeenCalled();
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it("checks the scope of the apartment of an assignment that is changed or removed", async () => {
    ergebnisse["Wohnungen_Zimmer_Zuordnungen.select"] = { data: { id: ZUORDNUNG_A, wohnung_id: WOHNUNG_ID }, error: null };
    mockWohnungIds.mockResolvedValue([ANDERE_WOHNUNG_ID]);
    expect(fehlercode(await zuordnungAendernAction({ zuordnungId: ZUORDNUNG_A, gueltigAb: "2025-01-01", gueltigBis: null }))).toBe("42501");
    expect(fehlercode(await zuordnungEntfernenAction({ zuordnungId: ZUORDNUNG_A }))).toBe("42501");
    expect(aufrufeVon("Wohnungen_Zimmer_Zuordnungen", "update")).toHaveLength(0);
    expect(aufrufeVon("Wohnungen_Zimmer_Zuordnungen", "delete")).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------

describe("zimmerUebersichtLadenAction", () => {
  it("loads rooms in the order of creation date and ID, with numbers as numbers", async () => {
    const result = await zimmerUebersichtLadenAction(WOHNUNG_ID);
    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data.wohnungsgroesse).toBe(70);
    expect(result.data.zimmer.map((zimmer) => zimmer.name)).toEqual(["Zimmer A", "Zimmer B", "Küche", "Bad", "Flur"]);
    expect(result.data.zimmer[0]).toEqual({ id: ZIMMER_A, name: "Zimmer A", flaeche: 30, typ: "einzeln" });
    expect(result.data.vertraegeSichtbar).toBe(true);

    const zimmerAbfrage = aufrufeVon("Wohnungen_Zimmer")[0];
    expect(schritt(zimmerAbfrage, "eq")).toEqual([["wohnung_id", WOHNUNG_ID]]);
    expect(schritt(zimmerAbfrage, "order").map((args) => args[0])).toEqual(["erstellt_am", "id"]);
  });

  it("only reads apartments that are not in the recycle bin", async () => {
    await zimmerUebersichtLadenAction(WOHNUNG_ID);
    const wohnungAbfrage = aufrufeVon("Wohnungen")[0];
    expect(schritt(wohnungAbfrage, "is")).toEqual([["geloescht_am", null]]);
  });

  it("returns assignments and tenancies with names, areas and the end at the last move-out", async () => {
    ergebnisse["Mieter.select"] = {
      data: [
        { mietverhaeltnis_id: MV_A, auszug: "2025-03-31", person: { vorname: "Alex", nachname: "Muster" } },
        { mietverhaeltnis_id: MV_A, auszug: "2025-02-28", person: { vorname: "Cem", nachname: "Probe" } },
        { mietverhaeltnis_id: MV_B, auszug: null, person: { vorname: "Bea", nachname: "Beispiel" } },
      ],
      error: null,
    };
    const result = await zimmerUebersichtLadenAction(WOHNUNG_ID);
    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data.zuordnungen).toEqual([
      { id: ZUORDNUNG_A, zimmer_id: ZIMMER_A, mietverhaeltnis_id: MV_A, gueltig_ab: "2024-01-01", gueltig_bis: null },
      { id: ZUORDNUNG_B, zimmer_id: ZIMMER_B, mietverhaeltnis_id: MV_B, gueltig_ab: "2024-01-01", gueltig_bis: null },
    ]);
    const a = result.data.vertraege.find((vertrag) => vertrag.id === MV_A);
    const b = result.data.vertraege.find((vertrag) => vertrag.id === MV_B);
    // All tenants of the tenancy moved out: it ends at the last move-out although the contract has no end
    expect(a).toEqual({ id: MV_A, beginn: "2024-01-01", ende: "2025-03-31", flaeche: null, bezeichnung: "Alex Muster, Cem Probe" });
    // One tenant has not moved out: the contract dates apply, area as number
    expect(b).toEqual({ id: MV_B, beginn: "2024-01-01", ende: null, flaeche: 25, bezeichnung: "Bea Beispiel" });
    expect(aufrufeVon("Mieter_Mietverhaeltnisse")[0] && schritt(aufrufeVon("Mieter_Mietverhaeltnisse")[0], "is")).toEqual([["geloescht_am", null]]);
  });

  it("an earlier contract end wins over a later move-out", async () => {
    ergebnisse["Mieter_Mietverhaeltnisse.select"] = {
      data: [{ id: MV_A, flaeche: null, vertragsbeginn: "2024-01-01", vertragsende: "2025-01-31" }],
      error: null,
    };
    ergebnisse["Mieter.select"] = { data: [{ mietverhaeltnis_id: MV_A, auszug: "2025-06-30", person: null }], error: null };
    const result = await zimmerUebersichtLadenAction(WOHNUNG_ID);
    expect(result.success && result.data.vertraege[0].ende).toBe("2025-01-31");
    expect(result.success && result.data.vertraege[0].bezeichnung).toBe("Ohne Namen");
  });

  it.each([
    ["moved-out tenant first", [{ auszug: "2025-03-31" }, { auszug: null }]],
    ["tenant who still lives there first", [{ auszug: null }, { auszug: "2025-03-31" }]],
  ])("a tenancy with one tenant moved out and another still living there does not end (%s)", async (_name, mieter) => {
    ergebnisse["Mieter.select"] = {
      data: mieter.map((eintrag, index) => ({ mietverhaeltnis_id: MV_A, auszug: eintrag.auszug, person: { vorname: `Person${index}`, nachname: "Muster" } })),
      error: null,
    };
    const result = await zimmerUebersichtLadenAction(WOHNUNG_ID);
    expect(result.success).toBe(true);
    if (!result.success) return;
    // The tenancy has no contract end and one tenant has not moved out: it is still running (ende null)
    expect(result.data.vertraege.find((vertrag) => vertrag.id === MV_A)?.ende).toBeNull();
  });

  it("without the right mieter ansehen: no tenancies, no assignments, vertraegeSichtbar false, and these tables are not read", async () => {
    verweigere(["mieter", "ansehen"]);
    const result = await zimmerUebersichtLadenAction(WOHNUNG_ID);
    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data.vertraegeSichtbar).toBe(false);
    expect(result.data.vertraege).toEqual([]);
    expect(result.data.zuordnungen).toEqual([]);
    expect(result.data.zimmer).toHaveLength(5);
    expect(mockFrom).not.toHaveBeenCalledWith("Wohnungen_Zimmer_Zuordnungen");
    expect(mockFrom).not.toHaveBeenCalledWith("Mieter_Mietverhaeltnisse");
    expect(mockFrom).not.toHaveBeenCalledWith("Mieter");
  });

  it.each(["Wohnungen.select", "Wohnungen_Zimmer.select", "Wohnungen_Zimmer_Zuordnungen.select", "Mieter_Mietverhaeltnisse.select", "Mieter.select"])(
    "a read error (%s) is an error, never an empty list",
    async (schluessel) => {
      ergebnisse[schluessel] = { data: null, error: { code: "42501", message: "interne Meldung mit Details" } };
      const result = await zimmerUebersichtLadenAction(WOHNUNG_ID);
      expect(result.success).toBe(false);
      if (result.success) return;
      expect(result.error.code).toBe("42501");
      // The database text never leaves the function
      expect(result.error.message).not.toContain("interne Meldung");
    }
  );

  it("maps an unknown read error to the fallback", async () => {
    ergebnisse["Wohnungen_Zimmer.select"] = { data: null, error: { code: "XX000", message: "boom" } };
    const result = await zimmerUebersichtLadenAction(WOHNUNG_ID);
    expect(fehlercode(result)).toBe("UNBEKANNT");
  });

  it("returns ZI006 for an apartment that is not visible (also in the recycle bin)", async () => {
    ergebnisse["Wohnungen.select"] = { data: null, error: null };
    expect(fehlercode(await zimmerUebersichtLadenAction(WOHNUNG_ID))).toBe("ZI006");
  });

  it("rejects a malformed row instead of skipping it", async () => {
    ergebnisse["Wohnungen_Zimmer.select"] = { data: [{ id: ZIMMER_A, name: "Zimmer A", flaeche: 0, typ: "einzeln" }], error: null };
    expect(fehlercode(await zimmerUebersichtLadenAction(WOHNUNG_ID))).toBe("UNBEKANNT");
    ergebnisse["Wohnungen_Zimmer.select"] = { data: [{ id: ZIMMER_A, name: "Zimmer A", flaeche: 10, typ: "wohnzimmer" }], error: null };
    expect(fehlercode(await zimmerUebersichtLadenAction(WOHNUNG_ID))).toBe("UNBEKANNT");
    ergebnisse["Wohnungen_Zimmer.select"] = { data: "kein array", error: null };
    expect(fehlercode(await zimmerUebersichtLadenAction(WOHNUNG_ID))).toBe("UNBEKANNT");
  });

  it("an empty room list is a valid answer (no rooms yet)", async () => {
    ergebnisse["Wohnungen_Zimmer.select"] = { data: [], error: null };
    const result = await zimmerUebersichtLadenAction(WOHNUNG_ID);
    expect(result.success && result.data.zimmer).toEqual([]);
  });

  it("an apartment without size gives wohnungsgroesse null", async () => {
    ergebnisse["Wohnungen.select"] = { data: { id: WOHNUNG_ID, groesse: null }, error: null };
    const result = await zimmerUebersichtLadenAction(WOHNUNG_ID);
    expect(result.success && result.data.wohnungsgroesse).toBeNull();
  });

  it("rejects an invalid apartment ID with ZI004 without a query", async () => {
    expect(fehlercode(await zimmerUebersichtLadenAction("keine-uuid"))).toBe("ZI004");
    expect(mockFrom).not.toHaveBeenCalled();
  });

  it("does not revalidate or log personal data", async () => {
    await zimmerUebersichtLadenAction(WOHNUNG_ID);
    expect(mockRevalidatePath).not.toHaveBeenCalled();
    expect(mockLogAction).toHaveBeenCalledWith("zimmerUebersichtLaden", "success", {});
    expect(JSON.stringify(mockLogAction.mock.calls)).not.toContain("Muster");
  });
});

// ---------------------------------------------------------------------------

describe("zimmerSpeichernAction", () => {
  const neu = (overrides: Record<string, unknown> = {}) => ({ wohnungId: WOHNUNG_ID, zimmerId: null, name: "Zimmer C", flaeche: 12.5, typ: "einzeln" as const, ...overrides });

  it("creates a room: trimmed name, exact fields, no organisation or user from the client", async () => {
    ergebnisse["Wohnungen_Zimmer.insert"] = { data: [{ id: ZIMMER_A }], error: null };
    const result = await zimmerSpeichernAction(neu({ name: "  Zimmer C  " }) as never);
    expect(result).toEqual({ success: true, data: { zimmerId: ZIMMER_A } });
    const insert = aufrufeVon("Wohnungen_Zimmer", "insert")[0];
    expect(schritt(insert, "insert")).toEqual([[{ wohnung_id: WOHNUNG_ID, name: "Zimmer C", flaeche: 12.5, typ: "einzeln" }]]);
    expect(mockRevalidatePath).toHaveBeenCalledWith("/wohnungen");
  });

  it("changes a room by ID and apartment and revalidates", async () => {
    ergebnisse["Wohnungen_Zimmer.update"] = { data: [{ id: ZIMMER_A }], error: null };
    const result = await zimmerSpeichernAction(neu({ zimmerId: ZIMMER_A, typ: "gemeinschaft" }) as never);
    expect(result).toEqual({ success: true, data: { zimmerId: ZIMMER_A } });
    const update = aufrufeVon("Wohnungen_Zimmer", "update")[0];
    expect(schritt(update, "update")).toEqual([[{ name: "Zimmer C", flaeche: 12.5, typ: "gemeinschaft" }]]);
    expect(schritt(update, "eq")).toEqual([
      ["id", ZIMMER_A],
      ["wohnung_id", WOHNUNG_ID],
    ]);
  });

  it("a change that affects no row is ZI006, not a success, and nothing is revalidated", async () => {
    ergebnisse["Wohnungen_Zimmer.update"] = { data: [], error: null };
    const result = await zimmerSpeichernAction(neu({ zimmerId: ZIMMER_A }) as never);
    expect(fehlercode(result)).toBe("ZI006");
    expect(mockRevalidatePath).not.toHaveBeenCalled();
    expect(mockLogAction).toHaveBeenCalledWith("zimmerSpeichern", "failed", { code: "ZI006" });
  });

  it("a creation without a returned row is an error", async () => {
    ergebnisse["Wohnungen_Zimmer.insert"] = { data: [], error: null };
    expect(fehlercode(await zimmerSpeichernAction(neu() as never))).toBe("UNBEKANNT");
  });

  it.each([
    ["empty name", { name: "" }],
    ["blank name", { name: "   " }],
    ["name of 101 characters", { name: "x".repeat(101) }],
    ["name that is not a string", { name: 5 }],
    ["area 0", { flaeche: 0 }],
    ["negative area", { flaeche: -3 }],
    ["area above 100000", { flaeche: 100000.01 }],
    ["area with three decimals", { flaeche: 10.123 }],
    ["NaN area", { flaeche: Number.NaN }],
    ["infinite area", { flaeche: Number.POSITIVE_INFINITY }],
    ["area as text", { flaeche: "12" }],
    ["unknown type", { typ: "wohnzimmer" }],
    ["missing type", { typ: undefined }],
    ["apartment ID that is not a UUID", { wohnungId: "1" }],
    ["room ID that is not a UUID", { zimmerId: "1" }],
  ])("rejects %s with ZI004 before any database call", async (_name, overrides) => {
    const result = await zimmerSpeichernAction(neu(overrides) as never);
    expect(fehlercode(result)).toBe("ZI004");
    expect(mockFrom).not.toHaveBeenCalled();
    expect(mockRevalidatePath).not.toHaveBeenCalled();
  });

  it("accepts the limits: name of 100 characters, area 100000 and 0.01", async () => {
    ergebnisse["Wohnungen_Zimmer.insert"] = { data: [{ id: ZIMMER_A }], error: null };
    expect((await zimmerSpeichernAction(neu({ name: "x".repeat(100), flaeche: 100000 }) as never)).success).toBe(true);
    expect((await zimmerSpeichernAction(neu({ flaeche: 0.01 }) as never)).success).toBe(true);
  });

  it("maps trigger and CHECK errors to German messages without database text", async () => {
    ergebnisse["Wohnungen_Zimmer.update"] = { data: null, error: { code: "ZI001", message: "ZI001: geheime Details" } };
    const zi001 = await zimmerSpeichernAction(neu({ zimmerId: ZIMMER_A, typ: "gemeinschaft" }) as never);
    expect(fehlercode(zi001)).toBe("ZI001");
    expect(!zi001.success && zi001.error.message).not.toContain("geheime");
    ergebnisse["Wohnungen_Zimmer.update"] = { data: null, error: { code: "23514", message: "check" } };
    expect(fehlercode(await zimmerSpeichernAction(neu({ zimmerId: ZIMMER_A }) as never))).toBe("ZI004");
    ergebnisse["Wohnungen_Zimmer.update"] = { data: null, error: { code: "42501", message: "rls" } };
    expect(fehlercode(await zimmerSpeichernAction(neu({ zimmerId: ZIMMER_A }) as never))).toBe("42501");
  });

  it("returns the fallback and logs only the kind when the database throws", async () => {
    mockFrom.mockImplementationOnce(() => {
      throw new Error("Netzwerk mit Details");
    });
    const result = await zimmerSpeichernAction(neu() as never);
    expect(fehlercode(result)).toBe("UNBEKANNT");
    expect(mockLogAction).toHaveBeenCalledWith("zimmerSpeichern", "error", { code: "UNEXPECTED" });
    expect(JSON.stringify(mockLogAction.mock.calls)).not.toContain("Details");
  });
});

describe("zimmerLoeschenAction", () => {
  it("deletes by ID and apartment, revalidates and logs without data", async () => {
    ergebnisse["Wohnungen_Zimmer.delete"] = { data: [{ id: ZIMMER_A }], error: null };
    const result = await zimmerLoeschenAction({ wohnungId: WOHNUNG_ID, zimmerId: ZIMMER_A });
    expect(result).toEqual({ success: true, data: undefined });
    const loeschen = aufrufeVon("Wohnungen_Zimmer", "delete")[0];
    expect(schritt(loeschen, "eq")).toEqual([
      ["id", ZIMMER_A],
      ["wohnung_id", WOHNUNG_ID],
    ]);
    expect(mockRevalidatePath).toHaveBeenCalledWith("/wohnungen");
    expect(mockLogAction).toHaveBeenCalledWith("zimmerLoeschen", "success", {});
  });

  it("a delete that affects no row is ZI006", async () => {
    ergebnisse["Wohnungen_Zimmer.delete"] = { data: [], error: null };
    expect(fehlercode(await zimmerLoeschenAction({ wohnungId: WOHNUNG_ID, zimmerId: ZIMMER_A }))).toBe("ZI006");
    expect(mockRevalidatePath).not.toHaveBeenCalled();
  });

  it("rejects invalid IDs without a database call", async () => {
    expect(fehlercode(await zimmerLoeschenAction({ wohnungId: WOHNUNG_ID, zimmerId: "x" }))).toBe("ZI004");
    expect(fehlercode(await zimmerLoeschenAction({ wohnungId: "x", zimmerId: ZIMMER_A }))).toBe("ZI004");
    expect(mockFrom).not.toHaveBeenCalled();
  });

  it("maps a database error", async () => {
    ergebnisse["Wohnungen_Zimmer.delete"] = { data: null, error: { code: "42501", message: "x" } };
    expect(fehlercode(await zimmerLoeschenAction({ wohnungId: WOHNUNG_ID, zimmerId: ZIMMER_A }))).toBe("42501");
  });
});

describe("zimmerZuordnenAction", () => {
  const eingabe = (overrides: Record<string, unknown> = {}) => ({
    wohnungId: WOHNUNG_ID,
    zimmerId: ZIMMER_A,
    mietverhaeltnisId: MV_A,
    gueltigAb: "2025-01-01",
    gueltigBis: null,
    ...overrides,
  });

  it("assigns with an open end and with an end date (inclusive)", async () => {
    ergebnisse["Wohnungen_Zimmer_Zuordnungen.insert"] = { data: [{ id: ZUORDNUNG_A }], error: null };
    expect(await zimmerZuordnenAction(eingabe() as never)).toEqual({ success: true, data: { zuordnungId: ZUORDNUNG_A } });
    expect(await zimmerZuordnenAction(eingabe({ gueltigBis: "2025-01-01" }) as never)).toEqual({ success: true, data: { zuordnungId: ZUORDNUNG_A } });
    const inserts = aufrufeVon("Wohnungen_Zimmer_Zuordnungen", "insert");
    expect(schritt(inserts[0], "insert")).toEqual([
      [{ wohnung_id: WOHNUNG_ID, zimmer_id: ZIMMER_A, mietverhaeltnis_id: MV_A, gueltig_ab: "2025-01-01", gueltig_bis: null }],
    ]);
    expect(schritt(inserts[1], "insert")[0]).toEqual([expect.objectContaining({ gueltig_bis: "2025-01-01" })]);
    expect(mockRevalidatePath).toHaveBeenCalledWith("/wohnungen");
  });

  it.each([
    ["end before start", { gueltigBis: "2024-12-31" }],
    ["start that is not a date", { gueltigAb: "01.01.2025" }],
    ["impossible start date", { gueltigAb: "2025-02-30" }],
    ["start before 1900", { gueltigAb: "1899-12-31" }],
    ["end after 2100", { gueltigBis: "2101-01-01" }],
    ["missing end (undefined instead of null)", { gueltigBis: undefined }],
    ["room that is not a UUID", { zimmerId: "x" }],
    ["tenancy that is not a UUID", { mietverhaeltnisId: "x" }],
    ["apartment that is not a UUID", { wohnungId: "x" }],
  ])("rejects %s with ZI004 before any database call", async (_name, overrides) => {
    expect(fehlercode(await zimmerZuordnenAction(eingabe(overrides) as never))).toBe("ZI004");
    expect(mockFrom).not.toHaveBeenCalled();
  });

  it("maps the rule errors ZI001 and ZI002 and a foreign key violation", async () => {
    ergebnisse["Wohnungen_Zimmer_Zuordnungen.insert"] = { data: null, error: { code: "ZI001", message: "x" } };
    expect(fehlercode(await zimmerZuordnenAction(eingabe() as never))).toBe("ZI001");
    ergebnisse["Wohnungen_Zimmer_Zuordnungen.insert"] = { data: null, error: { code: "ZI002", message: "x" } };
    const zi002 = await zimmerZuordnenAction(eingabe() as never);
    expect(fehlercode(zi002)).toBe("ZI002");
    expect(!zi002.success && zi002.error.message).toContain("bereits einem anderen Mietverhältnis");
    ergebnisse["Wohnungen_Zimmer_Zuordnungen.insert"] = { data: null, error: { code: "23503", message: "x" } };
    expect(fehlercode(await zimmerZuordnenAction(eingabe() as never))).toBe("23503");
    expect(mockRevalidatePath).not.toHaveBeenCalled();
  });
});

describe("zuordnungAendernAction", () => {
  beforeEach(() => {
    ergebnisse["Wohnungen_Zimmer_Zuordnungen.select"] = { data: { id: ZUORDNUNG_A, wohnung_id: WOHNUNG_ID }, error: null };
  });

  it("changes only the period of the assignment", async () => {
    ergebnisse["Wohnungen_Zimmer_Zuordnungen.update"] = { data: [{ id: ZUORDNUNG_A }], error: null };
    const result = await zuordnungAendernAction({ zuordnungId: ZUORDNUNG_A, gueltigAb: "2025-02-01", gueltigBis: "2025-12-31" });
    expect(result).toEqual({ success: true, data: undefined });
    const update = aufrufeVon("Wohnungen_Zimmer_Zuordnungen", "update")[0];
    expect(schritt(update, "update")).toEqual([[{ gueltig_ab: "2025-02-01", gueltig_bis: "2025-12-31" }]]);
    expect(schritt(update, "eq")).toEqual([["id", ZUORDNUNG_A]]);
  });

  it("a change that affects no row is ZI006", async () => {
    ergebnisse["Wohnungen_Zimmer_Zuordnungen.update"] = { data: [], error: null };
    expect(fehlercode(await zuordnungAendernAction({ zuordnungId: ZUORDNUNG_A, gueltigAb: "2025-02-01", gueltigBis: null }))).toBe("ZI006");
  });

  it("an assignment that cannot be read is ZI006 and nothing is written", async () => {
    ergebnisse["Wohnungen_Zimmer_Zuordnungen.select"] = { data: null, error: null };
    expect(fehlercode(await zuordnungAendernAction({ zuordnungId: ZUORDNUNG_A, gueltigAb: "2025-02-01", gueltigBis: null }))).toBe("ZI006");
    expect(aufrufeVon("Wohnungen_Zimmer_Zuordnungen", "update")).toHaveLength(0);
  });

  it("rejects an end before the start and invalid IDs without a database call", async () => {
    expect(fehlercode(await zuordnungAendernAction({ zuordnungId: ZUORDNUNG_A, gueltigAb: "2025-02-01", gueltigBis: "2025-01-31" }))).toBe("ZI004");
    expect(fehlercode(await zuordnungAendernAction({ zuordnungId: "x", gueltigAb: "2025-02-01", gueltigBis: null }))).toBe("ZI004");
    expect(mockFrom).not.toHaveBeenCalled();
  });

  it("maps ZI002 (overlap) and ZI003 (immutable)", async () => {
    ergebnisse["Wohnungen_Zimmer_Zuordnungen.update"] = { data: null, error: { code: "ZI002", message: "x" } };
    expect(fehlercode(await zuordnungAendernAction({ zuordnungId: ZUORDNUNG_A, gueltigAb: "2025-02-01", gueltigBis: null }))).toBe("ZI002");
    ergebnisse["Wohnungen_Zimmer_Zuordnungen.update"] = { data: null, error: { code: "ZI003", message: "x" } };
    expect(fehlercode(await zuordnungAendernAction({ zuordnungId: ZUORDNUNG_A, gueltigAb: "2025-02-01", gueltigBis: null }))).toBe("ZI003");
  });
});

describe("zuordnungEntfernenAction", () => {
  beforeEach(() => {
    ergebnisse["Wohnungen_Zimmer_Zuordnungen.select"] = { data: { id: ZUORDNUNG_A, wohnung_id: WOHNUNG_ID }, error: null };
  });

  it("removes the assignment by ID", async () => {
    ergebnisse["Wohnungen_Zimmer_Zuordnungen.delete"] = { data: [{ id: ZUORDNUNG_A }], error: null };
    expect(await zuordnungEntfernenAction({ zuordnungId: ZUORDNUNG_A })).toEqual({ success: true, data: undefined });
    expect(schritt(aufrufeVon("Wohnungen_Zimmer_Zuordnungen", "delete")[0], "eq")).toEqual([["id", ZUORDNUNG_A]]);
    expect(mockRevalidatePath).toHaveBeenCalledWith("/wohnungen");
  });

  it("a delete that affects no row is ZI006", async () => {
    ergebnisse["Wohnungen_Zimmer_Zuordnungen.delete"] = { data: [], error: null };
    expect(fehlercode(await zuordnungEntfernenAction({ zuordnungId: ZUORDNUNG_A }))).toBe("ZI006");
    expect(mockRevalidatePath).not.toHaveBeenCalled();
  });

  it("rejects an invalid ID without a database call", async () => {
    expect(fehlercode(await zuordnungEntfernenAction({ zuordnungId: "x" }))).toBe("ZI004");
    expect(mockFrom).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------

/** What the user sees for the equal split: A 45, B 25, vacancy 0 (70 m², common area 30 m² / 2 single rooms). */
function uebernehmenEingabe(overrides: Record<string, unknown> = {}) {
  return {
    wohnungId: WOHNUNG_ID,
    stichtag: "2025-06-01",
    verteilung: "gleich" as const,
    erwartet: {
      vertraege: [
        { mietverhaeltnisId: MV_A, flaeche: 45 },
        { mietverhaeltnisId: MV_B, flaeche: 25 },
      ],
      leerstand: 0,
    },
    ...overrides,
  };
}

describe("zimmerVorschlagUebernehmenAction", () => {
  it("calculates on the server and writes the server's areas through the RPC, once (equal split)", async () => {
    const result = await zimmerVorschlagUebernehmenAction(uebernehmenEingabe() as never);
    expect(result).toEqual({ success: true, data: { anzahl: 2 } });
    expect(mockRpc).toHaveBeenCalledTimes(1);
    expect(mockRpc).toHaveBeenCalledWith("zimmer_flaechen_uebernehmen", {
      p_wohnung_id: WOHNUNG_ID,
      p_flaechen: [
        { mietverhaeltnis_id: MV_A, flaeche: 45 },
        { mietverhaeltnis_id: MV_B, flaeche: 25 },
      ],
    });
    expect(mockRevalidatePath).toHaveBeenCalledWith("/wohnungen");
    expect(mockRevalidatePath).toHaveBeenCalledWith("/mieter");
    expect(mockRevalidatePath).toHaveBeenCalledWith("/finanzen");
  });

  it("proportional split: A 52.5, B 17.5", async () => {
    const eingabe = uebernehmenEingabe({
      verteilung: "groesse",
      erwartet: {
        vertraege: [
          { mietverhaeltnisId: MV_A, flaeche: 52.5 },
          { mietverhaeltnisId: MV_B, flaeche: 17.5 },
        ],
        leerstand: 0,
      },
    });
    expect((await zimmerVorschlagUebernehmenAction(eingabe as never)).success).toBe(true);
    expect(mockRpc).toHaveBeenCalledWith("zimmer_flaechen_uebernehmen", {
      p_wohnung_id: WOHNUNG_ID,
      p_flaechen: [
        { mietverhaeltnis_id: MV_A, flaeche: 52.5 },
        { mietverhaeltnis_id: MV_B, flaeche: 17.5 },
      ],
    });
  });

  it("client numbers are never written: a different area than the server's is refused, nothing is sent", async () => {
    const eingabe = uebernehmenEingabe({
      erwartet: {
        vertraege: [
          { mietverhaeltnisId: MV_A, flaeche: 50 },
          { mietverhaeltnisId: MV_B, flaeche: 20 },
        ],
        leerstand: 0,
      },
    });
    const result = await zimmerVorschlagUebernehmenAction(eingabe as never);
    expect(fehlercode(result)).toBe("VORSCHLAG_GEAENDERT");
    expect(!result.success && result.error.message).toContain("neu");
    expect(mockRpc).not.toHaveBeenCalled();
    expect(mockRevalidatePath).not.toHaveBeenCalled();
  });

  it("refuses when the data changed since the user saw the suggestion (room B grew by 1 m²)", async () => {
    const zimmer = (ergebnisse["Wohnungen_Zimmer.select"].data as { id: string; flaeche: number }[]).map((eintrag) => (eintrag.id === ZIMMER_B ? { ...eintrag, flaeche: 11 } : eintrag));
    ergebnisse["Wohnungen.select"] = { data: { id: WOHNUNG_ID, groesse: 71 }, error: null };
    ergebnisse["Wohnungen_Zimmer.select"] = { data: zimmer, error: null };
    expect(fehlercode(await zimmerVorschlagUebernehmenAction(uebernehmenEingabe() as never))).toBe("VORSCHLAG_GEAENDERT");
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it("refuses when the vacancy shown differs", async () => {
    const eingabe = uebernehmenEingabe({ erwartet: { ...uebernehmenEingabe().erwartet, leerstand: 5 } });
    expect(fehlercode(await zimmerVorschlagUebernehmenAction(eingabe as never))).toBe("VORSCHLAG_GEAENDERT");
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it("refuses when the shown list has a tenancy too many or too few, or a different one", async () => {
    const nurA = uebernehmenEingabe({ erwartet: { vertraege: [{ mietverhaeltnisId: MV_A, flaeche: 45 }], leerstand: 0 } });
    expect(fehlercode(await zimmerVorschlagUebernehmenAction(nurA as never))).toBe("VORSCHLAG_GEAENDERT");
    const fremd = uebernehmenEingabe({
      erwartet: {
        vertraege: [
          { mietverhaeltnisId: MV_A, flaeche: 45 },
          { mietverhaeltnisId: "b3333333-3333-4333-8333-333333333333", flaeche: 25 },
        ],
        leerstand: 0,
      },
    });
    expect(fehlercode(await zimmerVorschlagUebernehmenAction(fremd as never))).toBe("VORSCHLAG_GEAENDERT");
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it("refuses when the shown list has one tenancy too many and every other value is equal", async () => {
    // The shown areas are right for A and B, plus a tenancy of another apartment: only the length of the list differs
    const zuViel = uebernehmenEingabe({
      erwartet: {
        vertraege: [
          { mietverhaeltnisId: MV_A, flaeche: 45 },
          { mietverhaeltnisId: MV_B, flaeche: 25 },
          { mietverhaeltnisId: "b3333333-3333-4333-8333-333333333333", flaeche: 10 },
        ],
        leerstand: 0,
      },
    });
    const result = await zimmerVorschlagUebernehmenAction(zuViel as never);
    expect(fehlercode(result)).toBe("VORSCHLAG_GEAENDERT");
    expect(mockRpc).not.toHaveBeenCalled();
    expect(mockRevalidatePath).not.toHaveBeenCalled();
  });

  it("the comparison is in hundredths of m² (float noise does not matter, 0.01 does)", async () => {
    const rauschen = uebernehmenEingabe({
      erwartet: {
        vertraege: [
          { mietverhaeltnisId: MV_A, flaeche: 45.000000000001 },
          { mietverhaeltnisId: MV_B, flaeche: 24.999999999999 },
        ],
        leerstand: 0,
      },
    });
    expect((await zimmerVorschlagUebernehmenAction(rauschen as never)).success).toBe(true);
    // what is written are the server's exact hundredths, not the client's noisy numbers
    expect(mockRpc).toHaveBeenCalledWith("zimmer_flaechen_uebernehmen", {
      p_wohnung_id: WOHNUNG_ID,
      p_flaechen: [
        { mietverhaeltnis_id: MV_A, flaeche: 45 },
        { mietverhaeltnis_id: MV_B, flaeche: 25 },
      ],
    });
    mockRpc.mockClear();
    const abweichung = uebernehmenEingabe({
      erwartet: {
        vertraege: [
          { mietverhaeltnisId: MV_A, flaeche: 45.01 },
          { mietverhaeltnisId: MV_B, flaeche: 25 },
        ],
        leerstand: 0,
      },
    });
    expect(fehlercode(await zimmerVorschlagUebernehmenAction(abweichung as never))).toBe("VORSCHLAG_GEAENDERT");
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it("returns KEIN_VORSCHLAG with the reason text when there is no flat share, and does not call the RPC", async () => {
    ergebnisse["Wohnungen_Zimmer.select"] = {
      data: [
        { id: ZIMMER_A, name: "Zimmer A", flaeche: 40, typ: "einzeln" },
        { id: KUECHE, name: "Küche", flaeche: 30, typ: "gemeinschaft" },
      ],
      error: null,
    };
    const result = await zimmerVorschlagUebernehmenAction(uebernehmenEingabe() as never);
    expect(fehlercode(result)).toBe("KEIN_VORSCHLAG");
    expect(!result.success && result.error.message).toContain("Wohngemeinschaft");
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it("returns KEIN_VORSCHLAG when a room is assigned twice on the key date", async () => {
    const zuordnungen = ergebnisse["Wohnungen_Zimmer_Zuordnungen.select"].data as unknown[];
    ergebnisse["Wohnungen_Zimmer_Zuordnungen.select"] = {
      data: [...zuordnungen, { id: "c3333333-3333-4333-8333-333333333333", zimmer_id: ZIMMER_A, mietverhaeltnis_id: MV_B, gueltig_ab: "2024-01-01", gueltig_bis: null }],
      error: null,
    };
    const result = await zimmerVorschlagUebernehmenAction(uebernehmenEingabe() as never);
    expect(fehlercode(result)).toBe("KEIN_VORSCHLAG");
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it.each([
    ["stichtag that is not a date", { stichtag: "01.06.2025" }],
    ["impossible stichtag", { stichtag: "2025-13-01" }],
    ["unknown split", { verteilung: "halbe" }],
    ["no split", { verteilung: undefined }],
    ["apartment that is not a UUID", { wohnungId: "x" }],
    ["missing erwartet", { erwartet: undefined }],
    ["erwartet without list", { erwartet: { leerstand: 0 } }],
    ["erwartet without vacancy", { erwartet: { vertraege: [] } }],
    ["NaN vacancy", { erwartet: { vertraege: [], leerstand: Number.NaN } }],
    ["erwartet entry with a tenancy that is not a UUID", { erwartet: { vertraege: [{ mietverhaeltnisId: "x", flaeche: 1 }], leerstand: 0 } }],
    ["erwartet entry with non-finite area", { erwartet: { vertraege: [{ mietverhaeltnisId: MV_A, flaeche: Number.POSITIVE_INFINITY }], leerstand: 0 } }],
    [
      "erwartet with duplicate tenancy",
      {
        erwartet: {
          vertraege: [
            { mietverhaeltnisId: MV_A, flaeche: 45 },
            { mietverhaeltnisId: MV_A, flaeche: 45 },
          ],
          leerstand: 0,
        },
      },
    ],
  ])("rejects %s with ZI004 before any database call", async (_name, overrides) => {
    expect(fehlercode(await zimmerVorschlagUebernehmenAction(uebernehmenEingabe(overrides) as never))).toBe("ZI004");
    expect(mockFrom).not.toHaveBeenCalled();
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it("rejects more than 50 expected tenancies", async () => {
    const viele = Array.from({ length: 51 }, (_, i) => ({ mietverhaeltnisId: `b${String(i).padStart(7, "0")}-0000-4000-8000-000000000000`, flaeche: 1 }));
    expect(fehlercode(await zimmerVorschlagUebernehmenAction(uebernehmenEingabe({ erwartet: { vertraege: viele, leerstand: 0 } }) as never))).toBe("ZI004");
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it("passes on an RPC error as its mapped German message (all or nothing in the database)", async () => {
    mockRpc.mockResolvedValue({ data: null, error: { code: "ZI004", message: "interne Details" } });
    const result = await zimmerVorschlagUebernehmenAction(uebernehmenEingabe() as never);
    expect(fehlercode(result)).toBe("ZI004");
    expect(!result.success && result.error.message).not.toContain("interne");
    expect(mockRevalidatePath).not.toHaveBeenCalled();
    mockRpc.mockResolvedValue({ data: null, error: { code: "42501", message: "x" } });
    expect(fehlercode(await zimmerVorschlagUebernehmenAction(uebernehmenEingabe() as never))).toBe("42501");
    mockRpc.mockResolvedValue({ data: null, error: { code: "ZI006", message: "x" } });
    expect(fehlercode(await zimmerVorschlagUebernehmenAction(uebernehmenEingabe() as never))).toBe("ZI006");
  });

  it("an RPC answer with a different count than the entries sent is an error, not a success", async () => {
    mockRpc.mockResolvedValue({ data: 1, error: null });
    expect(fehlercode(await zimmerVorschlagUebernehmenAction(uebernehmenEingabe() as never))).toBe("UNBEKANNT");
    mockRpc.mockResolvedValue({ data: null, error: null });
    expect(fehlercode(await zimmerVorschlagUebernehmenAction(uebernehmenEingabe() as never))).toBe("UNBEKANNT");
    expect(mockRevalidatePath).not.toHaveBeenCalled();
  });

  it("a load error is returned as an error and nothing is written", async () => {
    ergebnisse["Wohnungen_Zimmer_Zuordnungen.select"] = { data: null, error: { code: "42501", message: "x" } };
    expect(fehlercode(await zimmerVorschlagUebernehmenAction(uebernehmenEingabe() as never))).toBe("42501");
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it("logs without personal data, amounts or IDs", async () => {
    await zimmerVorschlagUebernehmenAction(uebernehmenEingabe() as never);
    expect(mockLogAction).toHaveBeenCalledWith("zimmerVorschlagUebernehmen", "success", {});
    const text = JSON.stringify(mockLogAction.mock.calls);
    expect(text).not.toContain(WOHNUNG_ID);
    expect(text).not.toContain("Muster");
  });
});
