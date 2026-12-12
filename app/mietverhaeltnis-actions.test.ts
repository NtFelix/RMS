/** @jest-environment node */

/**
 * Tests for the tenancy actions (GH-17, phases 3B, 4 and 5).
 *
 * `jest.setup.js` mocks `@/lib/permissions` (always `true`) and `@/lib/auth-utils` globally; the negative cases
 * override them. All IDs, names and amounts are synthetic placeholders.
 */

import { revalidatePath } from "next/cache";
import { ensureAuth } from "@/lib/auth-utils";
import { hasPermission } from "@/lib/permissions";
import { getAccessibleWohnungIds } from "@/lib/object-scope";
import { logAction } from "@/lib/logging-middleware";
import {
  getMietverhaeltnisUebersichtAction,
  mietverhaeltnisAnlegenAction,
  mieteEntfernenAction,
  mieteSetzenAction,
  mieterUmzugAction,
  vertragsdatenSpeichernAction,
  restflaecheVerteilenSetzenAction,
  personenzahlLadenAction,
  personenzahlSetzenAction,
  personenzahlEntfernenAction,
} from "@/app/mietverhaeltnis-actions";

jest.mock("next/cache", () => ({ revalidatePath: jest.fn() }));
jest.mock("@/lib/logging-middleware", () => ({ logAction: jest.fn() }));

const MIETER_ID = "11111111-1111-4111-8111-111111111111";
const MV_ID = "22222222-2222-4222-8222-222222222222";
const MIETE_ID = "33333333-3333-4333-8333-333333333333";
const MIETE_ALT_ID = "44444444-4444-4444-8444-444444444444";
const FREMDE_MIETE_ID = "55555555-5555-4555-8555-555555555555";
const WOHNUNG_ID = "66666666-6666-4666-8666-666666666666";
const NEU_MV_ID = "77777777-7777-4777-8777-777777777777";
const NEU_MIETE_ID = "88888888-8888-4888-8888-888888888888";
const NEU_WOHNUNG_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

const mockHasPermission = hasPermission as jest.Mock;
const mockWohnungIds = getAccessibleWohnungIds as jest.Mock;
const mockEnsureAuth = ensureAuth as jest.Mock;
const mockLogAction = logAction as jest.Mock;
const mockRevalidatePath = revalidatePath as jest.Mock;

type Antwort = { data: unknown; error: unknown };

/** Per-table result of `.from(table).select().eq().maybeSingle()`, set by each test. */
let tableResults: Record<string, Antwort> = {};
/** Answers of list reads (`select().eq()` without `maybeSingle`) per table, e.g. the tenancies of an apartment. */
let listenErgebnisse: Record<string, Antwort> = {};
/** Result of the declaration-date query (`Mieter_Mietverhaeltnisse_Mieten`, awaited directly after `.eq()`). */
let erklaertErgebnis: Antwort = { data: [], error: null };
let erklaertWirft = false;
/** Result of `.update().eq().select()` on `Mieter_Mietverhaeltnisse`. */
let updateErgebnis: Antwort = { data: [{ id: MV_ID }], error: null };
/** Results of RPCs by name; `get_mietverhaeltnis_mieten` uses `historieDaten`. */
let rpcErgebnisse: Record<string, Antwort> = {};
let historieDaten: unknown[] = [];

const mockFrom = jest.fn();
const mockRpc = jest.fn();
const mockUpdate = jest.fn();
const mockUpdateFilter = jest.fn();
const mockSupabase = {
  from: mockFrom,
  rpc: (name: string, args: unknown) => mockRpc(name, args),
};

const MIETER_ZEILE = {
  id: MIETER_ID,
  mietverhaeltnis_id: MV_ID,
  wohnung_id: WOHNUNG_ID,
  einzug: "2020-01-01",
  Wohnungen: { miete: 800 },
};

function mieterMitMietverhaeltnis() {
  tableResults.Mieter = { data: MIETER_ZEILE, error: null };
}

function mieterOhneMietverhaeltnis(overrides: Record<string, unknown> = {}) {
  tableResults.Mieter = { data: { ...MIETER_ZEILE, mietverhaeltnis_id: null, ...overrides }, error: null };
}

const HISTORIE = [
  { miete_id: MIETE_ID, gueltig_ab: "2026-03-01", betrag: 850, aenderungsart: "vereinbarung", grund: "Indexierung", quelle: "app" },
  { miete_id: MIETE_ALT_ID, gueltig_ab: "2020-01-01", betrag: 700, aenderungsart: "vereinbarung", grund: null, quelle: "migration_bestand" },
];

beforeEach(() => {
  listenErgebnisse = {};
  jest.clearAllMocks();
  tableResults = {};
  erklaertErgebnis = { data: [], error: null };
  erklaertWirft = false;
  updateErgebnis = { data: [{ id: MV_ID }], error: null };
  historieDaten = HISTORIE;
  rpcErgebnisse = {
    mietverhaeltnis_miete_setzen: { data: FREMDE_MIETE_ID, error: null },
    mietverhaeltnis_anlegen: { data: NEU_MV_ID, error: null },
    mietverhaeltnis_miete_entfernen: { data: null, error: null },
    mietverhaeltnis_umzug: { data: NEU_MV_ID, error: null },
  };

  mockRpc.mockImplementation(async (name: string) => {
    if (name === "get_mietverhaeltnis_mieten") return { data: historieDaten, error: null };
    return rpcErgebnisse[name] ?? { data: null, error: null };
  });

  mockFrom.mockImplementation((table: string) => ({
    select: () => ({
      eq: () => {
        const ergebnis: Promise<Antwort> =
          table === "Mieter_Mietverhaeltnisse_Mieten" && erklaertWirft
            ? Promise.reject(new Error("Netzwerkfehler"))
            : Promise.resolve(table === "Mieter_Mietverhaeltnisse_Mieten" ? erklaertErgebnis : (listenErgebnisse[table] ?? { data: [], error: null }));
        return Object.assign(ergebnis, {
          maybeSingle: async () => tableResults[table] ?? { data: null, error: null },
        });
      },
    }),
    update: (werte: unknown) => {
      mockUpdate(table, werte);
      return {
        eq: (spalte: string, wert: unknown) => {
          mockUpdateFilter(spalte, wert);
          return { select: async () => updateErgebnis };
        },
      };
    },
  }));

  mockEnsureAuth.mockResolvedValue({ user: { id: "user-1" }, supabase: mockSupabase });
  mockHasPermission.mockResolvedValue(true);
  mockWohnungIds.mockResolvedValue(null);
  mieterMitMietverhaeltnis();
  tableResults.Mieter_Mietverhaeltnisse = {
    data: { id: MV_ID, wohnung_id: WOHNUNG_ID, vertragsbeginn: "2020-01-01", vertragsende: null, quelle: "app" },
    error: null,
  };
});

const setzenEingabe = (overrides: Record<string, unknown> = {}) => ({
  mieterId: MIETER_ID,
  gueltigAb: "2026-03-01",
  betrag: 850,
  grund: "  Indexierung  ",
  ...overrides,
});

const vertragsdatenEingabe = (overrides: Record<string, unknown> = {}) => ({
  mieterId: MIETER_ID,
  vertragsende: "2027-12-31",
  befristetBis: "2027-12-31",
  kuendigungEingangAm: "2026-09-01",
  kuendigungZum: "2026-11-30",
  kuendigungDurch: "mieter" as const,
  notiz: "  Haustiere erlaubt  ",
  flaeche: null,
  ...overrides,
});

const anlegenEingabe = (overrides: Record<string, unknown> = {}) => ({
  mieterId: MIETER_ID,
  vertragsbeginn: "2026-01-01",
  miete: 800,
  ...overrides,
});

/** Code of a failed result, `undefined` for a success. */
const fehlercode = (result: { success: boolean; error?: { code: string } }) => (result.success ? undefined : result.error?.code);

describe("sign-in and module right", () => {
  it("returns MV001 without database access when not signed in", async () => {
    mockEnsureAuth.mockRejectedValueOnce(new Error("Nicht authentifiziert"));
    const result = await getMietverhaeltnisUebersichtAction(MIETER_ID);
    expect(result).toEqual({ success: false, error: { code: "MV001", message: "Bitte melden Sie sich erneut an." } });
    expect(mockFrom).not.toHaveBeenCalled();
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it("returns MV001 for setzen when not signed in", async () => {
    mockEnsureAuth.mockRejectedValueOnce(new Error("Nicht authentifiziert"));
    const result = await mieteSetzenAction(setzenEingabe());
    expect(fehlercode(result)).toBe("MV001");
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it("returns MV001 for anlegen and vertragsdaten when not signed in, without writes", async () => {
    mockEnsureAuth.mockRejectedValue(new Error("Nicht authentifiziert"));
    expect(fehlercode(await mietverhaeltnisAnlegenAction(anlegenEingabe()))).toBe("MV001");
    expect(fehlercode(await vertragsdatenSpeichernAction(vertragsdatenEingabe()))).toBe("MV001");
    expect(mockRpc).not.toHaveBeenCalled();
    expect(mockUpdate).not.toHaveBeenCalled();
    expect(mockFrom).not.toHaveBeenCalled();
  });

  it("returns 42501 for reading without the right, no database call", async () => {
    mockHasPermission.mockResolvedValueOnce(false);
    const result = await getMietverhaeltnisUebersichtAction(MIETER_ID);
    expect(fehlercode(result)).toBe("42501");
    expect(mockFrom).not.toHaveBeenCalled();
  });

  it("requires bearbeiten AND ansehen for setzen: missing ansehen gives 42501 and no RPC call", async () => {
    mockHasPermission.mockImplementation(async (_modul: string, aktion: string) => aktion !== "ansehen");
    const result = await mieteSetzenAction(setzenEingabe());
    expect(fehlercode(result)).toBe("42501");
    expect(mockRpc).not.toHaveBeenCalled();
    expect(mockHasPermission).toHaveBeenCalledWith("mieter", "bearbeiten");
    expect(mockHasPermission).toHaveBeenCalledWith("mieter", "ansehen");
  });

  it("returns 42501 for entfernen without the write right, no RPC call", async () => {
    mockHasPermission.mockImplementation(async (_modul: string, aktion: string) => aktion === "ansehen");
    const result = await mieteEntfernenAction({ mieterId: MIETER_ID, mieteId: MIETE_ID });
    expect(fehlercode(result)).toBe("42501");
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it("requires erstellen AND ansehen for anlegen: missing erstellen gives 42501 and no RPC call", async () => {
    mockHasPermission.mockImplementation(async (_modul: string, aktion: string) => aktion !== "erstellen");
    const result = await mietverhaeltnisAnlegenAction(anlegenEingabe());
    expect(fehlercode(result)).toBe("42501");
    expect(mockRpc).not.toHaveBeenCalled();
    expect(mockFrom).not.toHaveBeenCalled();
  });

  it("returns 42501 for vertragsdaten without bearbeiten, no write and no RPC", async () => {
    mockHasPermission.mockImplementation(async (_modul: string, aktion: string) => aktion !== "bearbeiten");
    expect(fehlercode(await vertragsdatenSpeichernAction(vertragsdatenEingabe()))).toBe("42501");
    expect(mockUpdate).not.toHaveBeenCalled();
    expect(mockRpc).not.toHaveBeenCalled();
  });
});

describe("input validation (no RPC or update call)", () => {
  it.each([
    ["Betrag mit drei Nachkommastellen", { betrag: 10.005 }],
    ["negativer Betrag", { betrag: -1 }],
    ["Betrag ueber dem Limit", { betrag: 100000000 }],
    ["Betrag als Text", { betrag: "850" }],
    ["Betrag NaN", { betrag: Number.NaN }],
    ["Betrag unendlich", { betrag: Number.POSITIVE_INFINITY }],
    ["ungueltiges Datum", { gueltigAb: "2026-02-31" }],
    ["Datum vor 1900", { gueltigAb: "1899-12-31" }],
    ["Datum ohne Format", { gueltigAb: "01.03.2026" }],
    ["Grund zu lang", { grund: "x".repeat(501) }],
    ["ungueltige Mieter-ID", { mieterId: "keine-uuid" }],
  ])("setzen rejects %s with MV004 and does not call the database", async (_label, overrides) => {
    const result = await mieteSetzenAction(setzenEingabe(overrides));
    expect(fehlercode(result)).toBe("MV004");
    expect(mockRpc).not.toHaveBeenCalled();
    expect(mockFrom).not.toHaveBeenCalled();
  });

  it("rejects an invalid history entry ID for entfernen with MV004", async () => {
    const result = await mieteEntfernenAction({ mieterId: MIETER_ID, mieteId: "abc" });
    expect(fehlercode(result)).toBe("MV004");
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it.each([
    ["ungueltiges Vertragsbeginn", { vertragsbeginn: "2026-13-01" }],
    ["Vertragsbeginn im falschen Format", { vertragsbeginn: "01.01.2026" }],
    ["Miete mit drei Nachkommastellen", { miete: 800.123 }],
    ["Miete negativ", { miete: -5 }],
    ["Miete als Text", { miete: "800" }],
    ["ungueltige Mieter-ID", { mieterId: "nicht-gueltig" }],
  ])("anlegen rejects %s with MV004, no RPC call", async (_label, overrides) => {
    const result = await mietverhaeltnisAnlegenAction(anlegenEingabe(overrides));
    expect(fehlercode(result)).toBe("MV004");
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it.each([
    ["Vertragsende als Datum im falschen Format", { vertragsende: "31.12.2027" }],
    ["Vertragsende als leerer Text", { vertragsende: "" }],
    ["Befristet bis ungueltig", { befristetBis: "2027-02-30" }],
    ["Kuendigung Eingang ungueltig", { kuendigungEingangAm: "2026-00-10" }],
    ["Kuendigung wirksam zum fehlt", { kuendigungZum: undefined }],
    ["Kuendigung durch unbekannt", { kuendigungDurch: "andere" }],
    ["Notiz zu lang", { notiz: "x".repeat(2001) }],
    ["Notiz fehlt", { notiz: undefined }],
    ["ungueltige Mieter-ID", { mieterId: "123" }],
  ])("vertragsdaten rejects %s with MV004, no update", async (_label, overrides) => {
    const result = await vertragsdatenSpeichernAction(vertragsdatenEingabe(overrides) as Parameters<typeof vertragsdatenSpeichernAction>[0]);
    expect(fehlercode(result)).toBe("MV004");
    expect(mockUpdate).not.toHaveBeenCalled();
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it("accepts 0 and two decimal places and sends them as exact decimal string", async () => {
    const nullBetrag = await mieteSetzenAction(setzenEingabe({ betrag: 0, grund: "   " }));
    expect(nullBetrag.success).toBe(true);
    expect(mockRpc).toHaveBeenLastCalledWith("mietverhaeltnis_miete_setzen", expect.objectContaining({ p_betrag: "0.00", p_grund: null }));

    await mieteSetzenAction(setzenEingabe({ betrag: 1234.5 }));
    expect(mockRpc).toHaveBeenLastCalledWith("mietverhaeltnis_miete_setzen", expect.objectContaining({ p_betrag: "1234.50" }));
  });
});

describe("mieteSetzenAction", () => {
  it("calls the RPC with the server-side tenancy ID and revalidates", async () => {
    const result = await mieteSetzenAction(setzenEingabe());
    expect(result).toEqual({ success: true, data: { mieteId: FREMDE_MIETE_ID } });
    expect(mockRpc).toHaveBeenCalledWith("mietverhaeltnis_miete_setzen", {
      p_mietverhaeltnis_id: MV_ID,
      p_gueltig_ab: "2026-03-01",
      p_betrag: "850.00",
      p_aenderungsart: "vereinbarung",
      p_grund: "Indexierung",
    });
    expect(mockRevalidatePath).toHaveBeenCalledWith("/mieter");
    expect(mockRevalidatePath).toHaveBeenCalledWith("/finanzen");
  });

  it("ignores a tenancy ID sent by the client", async () => {
    const eingabe = { ...setzenEingabe(), mietverhaeltnisId: FREMDE_MIETE_ID, p_mietverhaeltnis_id: FREMDE_MIETE_ID };
    await mieteSetzenAction(eingabe as unknown as Parameters<typeof mieteSetzenAction>[0]);
    expect(mockRpc).toHaveBeenCalledWith("mietverhaeltnis_miete_setzen", expect.objectContaining({ p_mietverhaeltnis_id: MV_ID }));
  });

  it("returns MV003 for a tenant without tenancy and does not call the RPC", async () => {
    mieterOhneMietverhaeltnis();
    const result = await mieteSetzenAction(setzenEingabe());
    expect(fehlercode(result)).toBe("MV003");
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it("returns MV003 for an unknown tenant", async () => {
    tableResults.Mieter = { data: null, error: null };
    const result = await mieteSetzenAction(setzenEingabe());
    expect(fehlercode(result)).toBe("MV003");
  });

  it.each([
    ["MV004", "Die Eingabe ist ungültig."],
    ["42501", "Für diese Aktion fehlt die Berechtigung (Modul Mieter)."],
  ])("maps database error %s to a fixed message and drops the database text", async (code, message) => {
    rpcErgebnisse.mietverhaeltnis_miete_setzen = {
      data: null,
      error: { code, message: "Wert 850.00 fuer Max Muster verletzt Regel", details: "key=abc" },
    };
    const result = await mieteSetzenAction(setzenEingabe());
    expect(result).toEqual({ success: false, error: { code, message } });
    expect(mockRevalidatePath).not.toHaveBeenCalled();
  });

  it("logs only the action name, the event and the code", async () => {
    await mieteSetzenAction(setzenEingabe());
    expect(mockLogAction).toHaveBeenCalledWith("mieteSetzen", "success", {});
    const alleAttribute = JSON.stringify(mockLogAction.mock.calls);
    expect(alleAttribute).not.toContain("850");
    expect(alleAttribute).not.toContain("Indexierung");
    expect(alleAttribute).not.toContain(MIETER_ID);
  });
});

describe("getMietverhaeltnisUebersichtAction", () => {
  it("returns tenancy, history with numeric amounts, declaration dates, apartment rent and tenant flags", async () => {
    erklaertErgebnis = {
      data: [
        { id: MIETE_ID, erklaert_am: "2026-02-15" },
        { id: MIETE_ALT_ID, erklaert_am: null },
      ],
      error: null,
    };
    const result = await getMietverhaeltnisUebersichtAction(MIETER_ID);
    expect(result).toEqual({
      success: true,
      data: {
        mietverhaeltnis: expect.objectContaining({ id: MV_ID }),
        mieten: [
          { miete_id: MIETE_ID, gueltig_ab: "2026-03-01", betrag: 850, aenderungsart: "vereinbarung", grund: "Indexierung", erklaert_am: "2026-02-15", quelle: "app" },
          { miete_id: MIETE_ALT_ID, gueltig_ab: "2020-01-01", betrag: 700, aenderungsart: "vereinbarung", grund: null, erklaert_am: null, quelle: "migration_bestand" },
        ],
        wohnungsmiete: 800,
        mieterEinzug: "2020-01-01",
        istBewerber: false,
        // Apartment not readable in this test: no notes, option unknown
        flaechen: { hinweise: [], restflaecheVerteilen: null, optionAenderbar: true },
      },
    });
    expect(mockRpc).toHaveBeenCalledWith("get_mietverhaeltnis_mieten", { p_mietverhaeltnis_id: MV_ID });
  });

  it("keeps the history and leaves erklaert_am empty when the declaration-date query fails (fail-soft)", async () => {
    erklaertErgebnis = { data: null, error: { code: "42703", message: "column erklaert_am does not exist" } };
    const result = await getMietverhaeltnisUebersichtAction(MIETER_ID);
    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data.mieten).toHaveLength(2);
    expect(result.data.mieten.every((eintrag) => eintrag.erklaert_am === null)).toBe(true);
    expect(mockLogAction).toHaveBeenCalledWith("getMietverhaeltnisUebersicht", "failed", { code: "ERKLAERT_AM_NICHT_GELADEN" });
  });

  it("keeps the history when the declaration-date query throws (fail-soft)", async () => {
    erklaertWirft = true;
    const result = await getMietverhaeltnisUebersichtAction(MIETER_ID);
    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data.mieten.map((eintrag) => eintrag.miete_id)).toEqual([MIETE_ID, MIETE_ALT_ID]);
    expect(result.data.mieten.every((eintrag) => eintrag.erklaert_am === null)).toBe(true);
  });

  it("returns no tenancy and an empty history for a tenant without tenancy (no error)", async () => {
    mieterOhneMietverhaeltnis();
    const result = await getMietverhaeltnisUebersichtAction(MIETER_ID);
    expect(result).toEqual({
      success: true,
      data: { mietverhaeltnis: null, mieten: [], wohnungsmiete: 800, mieterEinzug: "2020-01-01", istBewerber: false, flaechen: null },
    });
    expect(mockRpc).not.toHaveBeenCalled();
    expect(mockFrom).not.toHaveBeenCalledWith("Mieter_Mietverhaeltnisse");
  });

  it("reports a missing move-in date and never an applicant (applicants live in Bewerber, not in Mieter)", async () => {
    mieterOhneMietverhaeltnis({ einzug: null });
    const result = await getMietverhaeltnisUebersichtAction(MIETER_ID);
    expect(result).toEqual({
      success: true,
      data: { mietverhaeltnis: null, mieten: [], wohnungsmiete: 800, mieterEinzug: null, istBewerber: false, flaechen: null },
    });
  });

  it("rejects an invalid tenant ID without database access", async () => {
    const result = await getMietverhaeltnisUebersichtAction("nicht-gueltig");
    expect(fehlercode(result)).toBe("MV004");
    expect(mockFrom).not.toHaveBeenCalled();
  });

  it("maps a database error of the tenant query", async () => {
    tableResults.Mieter = { data: null, error: { code: "42501", message: "permission denied for table Mieter" } };
    const result = await getMietverhaeltnisUebersichtAction(MIETER_ID);
    expect(result).toEqual({ success: false, error: { code: "42501", message: "Für diese Aktion fehlt die Berechtigung (Modul Mieter)." } });
  });

  it("adds the contract area notes of the tenancies running at the same time and the option of the apartment", async () => {
    tableResults.Wohnungen = { data: { groesse: 70, restflaeche_verteilen: false }, error: null };
    listenErgebnisse.Mieter_Mietverhaeltnisse = {
      data: [
        { id: MV_ID, flaeche: "50.00", vertragsbeginn: "2020-01-01", vertragsende: null },
        { id: NEU_MV_ID, flaeche: null, vertragsbeginn: "2024-01-01", vertragsende: null },
      ],
      error: null,
    };
    const result = await getMietverhaeltnisUebersichtAction(MIETER_ID);
    expect(result.success && result.data.flaechen).toEqual({
      hinweise: [
        { art: "leerstand", flaeche: 50, wohnungsgroesse: 70 },
        { art: "flaeche_fehlt", ohneFlaeche: 1, restflaecheVerteilen: false },
      ],
      restflaecheVerteilen: false,
      optionAenderbar: true,
    });
  });

  it("ends a tenancy for the notes at the last move-out of its tenants, and tells when the option may not be changed", async () => {
    mockHasPermission.mockImplementation(async (modul: string) => modul !== "wohnungen");
    tableResults.Wohnungen = { data: { groesse: 70, restflaeche_verteilen: false }, error: null };
    listenErgebnisse.Mieter_Mietverhaeltnisse = {
      data: [
        { id: MV_ID, flaeche: 50, vertragsbeginn: "2026-01-01", vertragsende: null },
        { id: "mv-b", flaeche: null, vertragsbeginn: "2020-01-01", vertragsende: null },
      ],
      error: null,
    };
    // b's only tenant moved out before this tenancy started: b no longer counts
    listenErgebnisse.Mieter = { data: [{ mietverhaeltnis_id: MV_ID, auszug: null }, { mietverhaeltnis_id: "mv-b", auszug: "2025-06-30" }], error: null };
    const result = await getMietverhaeltnisUebersichtAction(MIETER_ID);
    expect(result.success && result.data.flaechen).toEqual({
      hinweise: [{ art: "leerstand", flaeche: 50, wohnungsgroesse: 70 }],
      restflaecheVerteilen: false,
      optionAenderbar: false,
    });
  });

  it("reads only, never writes the tenancy tables", async () => {
    await getMietverhaeltnisUebersichtAction(MIETER_ID);
    const benutzteTabellen = mockFrom.mock.calls.map((call) => call[0]);
    // The last two reads are the contract area notes (apartment and its tenancies)
    expect([...benutzteTabellen].sort()).toEqual(
      ["Mieter", "Mieter", "Mieter_Mietverhaeltnisse", "Mieter_Mietverhaeltnisse", "Mieter_Mietverhaeltnisse_Mieten", "Wohnungen"].sort()
    );
    expect(mockUpdate).not.toHaveBeenCalled();
    expect(mockRevalidatePath).not.toHaveBeenCalled();
  });
});

describe("mieteEntfernenAction", () => {
  it("removes an entry of the tenancy history", async () => {
    const result = await mieteEntfernenAction({ mieterId: MIETER_ID, mieteId: MIETE_ID });
    expect(result).toEqual({ success: true, data: undefined });
    expect(mockRpc).toHaveBeenCalledWith("mietverhaeltnis_miete_entfernen", { p_miete_id: MIETE_ID });
    expect(mockRevalidatePath).toHaveBeenCalledWith("/mieter");
  });

  it("returns MV003 for an entry of another tenancy and does not remove it", async () => {
    const result = await mieteEntfernenAction({ mieterId: MIETER_ID, mieteId: FREMDE_MIETE_ID });
    expect(fehlercode(result)).toBe("MV003");
    expect(mockRpc).not.toHaveBeenCalledWith("mietverhaeltnis_miete_entfernen", expect.anything());
  });

  it("maps MV005 from the database to its fixed message", async () => {
    rpcErgebnisse.mietverhaeltnis_miete_entfernen = { data: null, error: { code: "MV005", message: "MV005: Historie darf nicht leer werden" } };
    const result = await mieteEntfernenAction({ mieterId: MIETER_ID, mieteId: MIETE_ID });
    expect(result).toEqual({
      success: false,
      error: { code: "MV005", message: "Die Miethistorie kann nicht vollständig entfernt werden." },
    });
  });

  it("returns MV003 for a tenant without tenancy", async () => {
    mieterOhneMietverhaeltnis();
    const result = await mieteEntfernenAction({ mieterId: MIETER_ID, mieteId: MIETE_ID });
    expect(fehlercode(result)).toBe("MV003");
    expect(mockRpc).not.toHaveBeenCalled();
  });
});

describe("mietverhaeltnisAnlegenAction", () => {
  it("creates the tenancy with exactly the given keys and revalidates", async () => {
    const result = await mietverhaeltnisAnlegenAction(anlegenEingabe());
    expect(result).toEqual({ success: true, data: { mietverhaeltnisId: NEU_MV_ID } });
    expect(mockRpc).toHaveBeenCalledWith("mietverhaeltnis_anlegen", {
      p_mieter_id: MIETER_ID,
      p_daten: { vertragsbeginn: "2026-01-01", miete: 800 },
    });
    expect(mockRevalidatePath).toHaveBeenCalledWith("/mieter");
    expect(mockRevalidatePath).toHaveBeenCalledWith("/finanzen");
  });

  it("sends only the keys that are set (omitted and null are left out)", async () => {
    await mietverhaeltnisAnlegenAction({ mieterId: MIETER_ID });
    expect(mockRpc).toHaveBeenLastCalledWith("mietverhaeltnis_anlegen", { p_mieter_id: MIETER_ID, p_daten: {} });

    await mietverhaeltnisAnlegenAction({ mieterId: MIETER_ID, vertragsbeginn: null, miete: null });
    expect(mockRpc).toHaveBeenLastCalledWith("mietverhaeltnis_anlegen", { p_mieter_id: MIETER_ID, p_daten: {} });
  });

  it("sends the rent as number with at most two decimal places", async () => {
    await mietverhaeltnisAnlegenAction(anlegenEingabe({ miete: 850.5 }));
    expect(mockRpc).toHaveBeenLastCalledWith("mietverhaeltnis_anlegen", expect.objectContaining({ p_daten: { vertragsbeginn: "2026-01-01", miete: 850.5 } }));
  });

  it("returns MV003 for an unknown tenant and does not call the RPC", async () => {
    tableResults.Mieter = { data: null, error: null };
    const result = await mietverhaeltnisAnlegenAction(anlegenEingabe());
    expect(fehlercode(result)).toBe("MV003");
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it("returns 42501 for a tenant outside the object scope, no RPC call", async () => {
    mockWohnungIds.mockResolvedValue(["99999999-9999-4999-8999-999999999999"]);
    const result = await mietverhaeltnisAnlegenAction(anlegenEingabe());
    expect(fehlercode(result)).toBe("42501");
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it.each([
    ["MV012", "Der Mieter gehört bereits zu einem Mietverhältnis."],
    ["MV007", "Die Wohnung fehlt oder befindet sich im Papierkorb."],
    ["42501", "Für diese Aktion fehlt die Berechtigung (Modul Mieter)."],
  ])("maps database error %s to its fixed message and drops the database text", async (code, message) => {
    rpcErgebnisse.mietverhaeltnis_anlegen = { data: null, error: { code, message: "Mieter Max Muster hat Wohnung 12", details: "id=abc" } };
    const result = await mietverhaeltnisAnlegenAction(anlegenEingabe());
    expect(result).toEqual({ success: false, error: { code, message } });
    expect(mockRevalidatePath).not.toHaveBeenCalled();
  });

  it("maps a violated CHECK constraint (23514) to MV004 with the check message", async () => {
    rpcErgebnisse.mietverhaeltnis_anlegen = { data: null, error: { code: "23514", message: "check constraint chk_vertragsende" } };
    const result = await mietverhaeltnisAnlegenAction(anlegenEingabe());
    expect(result).toEqual({
      success: false,
      error: { code: "MV004", message: "Die Angaben sind nicht zulässig. Bitte prüfen Sie die Daten." },
    });
  });

  it("returns UNBEKANNT when the RPC returns no ID", async () => {
    rpcErgebnisse.mietverhaeltnis_anlegen = { data: null, error: null };
    const result = await mietverhaeltnisAnlegenAction(anlegenEingabe());
    expect(fehlercode(result)).toBe("UNBEKANNT");
  });

  it("logs only the action name, the event and the code", async () => {
    await mietverhaeltnisAnlegenAction(anlegenEingabe());
    expect(mockLogAction).toHaveBeenCalledWith("mietverhaeltnisAnlegen", "success", {});
    const alleAttribute = JSON.stringify(mockLogAction.mock.calls);
    expect(alleAttribute).not.toContain("800");
    expect(alleAttribute).not.toContain(MIETER_ID);
  });
});

describe("vertragsdatenSpeichernAction", () => {
  const UPDATE_SPALTEN = ["vertragsende", "befristet_bis", "kuendigung_eingang_am", "kuendigung_zum", "kuendigung_durch", "notiz", "flaeche"];

  it("updates exactly the seven contract columns of the tenancy of this tenant", async () => {
    const result = await vertragsdatenSpeichernAction(vertragsdatenEingabe());
    expect(result).toEqual({ success: true, data: { flaechen: { hinweise: [], restflaecheVerteilen: null } } });
    expect(mockUpdate).toHaveBeenCalledWith("Mieter_Mietverhaeltnisse", {
      vertragsende: "2027-12-31",
      befristet_bis: "2027-12-31",
      kuendigung_eingang_am: "2026-09-01",
      kuendigung_zum: "2026-11-30",
      kuendigung_durch: "mieter",
      notiz: "Haustiere erlaubt",
      flaeche: null,
    });
    expect(Object.keys(mockUpdate.mock.calls[0][1]).sort()).toEqual([...UPDATE_SPALTEN].sort());
    expect(mockUpdateFilter).toHaveBeenCalledWith("id", MV_ID);
    expect(mockRevalidatePath).toHaveBeenCalledWith("/mieter");
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it("writes null for every empty field and never touches other columns", async () => {
    const result = await vertragsdatenSpeichernAction({
      mieterId: MIETER_ID,
      vertragsende: null,
      befristetBis: null,
      kuendigungEingangAm: null,
      kuendigungZum: null,
      kuendigungDurch: null,
      notiz: "   ",
      flaeche: null,
    });
    expect(result.success).toBe(true);
    expect(mockUpdate).toHaveBeenCalledWith("Mieter_Mietverhaeltnisse", {
      vertragsende: null,
      befristet_bis: null,
      kuendigung_eingang_am: null,
      kuendigung_zum: null,
      kuendigung_durch: null,
      notiz: null,
      flaeche: null,
    });
  });

  it("writes a contract area with up to two decimals", async () => {
    const result = await vertragsdatenSpeichernAction(vertragsdatenEingabe({ flaeche: 50.5 }));
    expect(result).toEqual({ success: true, data: { flaechen: { hinweise: [], restflaecheVerteilen: null } } });
    expect(mockUpdate).toHaveBeenCalledWith("Mieter_Mietverhaeltnisse", expect.objectContaining({ flaeche: 50.5 }));
  });

  it.each([
    ["zero", 0],
    ["negative", -1],
    ["above 100000", 100000.01],
    ["three decimals", 12.345],
    ["a string", "50"],
    ["missing (undefined)", undefined],
  ])("rejects a contract area that is %s with MV004 and does not update", async (_name, flaeche) => {
    const result = await vertragsdatenSpeichernAction(vertragsdatenEingabe({ flaeche }) as Parameters<typeof vertragsdatenSpeichernAction>[0]);
    expect(fehlercode(result)).toBe("MV004");
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it("returns the notes (but saves): areas above the apartment at the same time, a tenancy without area", async () => {
    tableResults.Wohnungen = { data: { groesse: 70, restflaeche_verteilen: false }, error: null };
    listenErgebnisse.Mieter_Mietverhaeltnisse = {
      data: [
        { id: MV_ID, flaeche: 50, vertragsbeginn: "2020-01-01", vertragsende: null },
        { id: "mv-b", flaeche: "40.00", vertragsbeginn: "2021-01-01", vertragsende: "2999-12-31" },
        { id: "mv-alt", flaeche: 30, vertragsbeginn: "2000-01-01", vertragsende: "2000-12-31" }, // ended before: does not count
        { id: "mv-c", flaeche: null, vertragsbeginn: "2022-01-01", vertragsende: null },
      ],
      error: null,
    };
    const result = await vertragsdatenSpeichernAction(vertragsdatenEingabe({ flaeche: 50 }));
    expect(result).toEqual({
      success: true,
      data: {
        flaechen: {
          hinweise: [
            { art: "summe_zu_gross", summe: 90, wohnungsgroesse: 70 },
            { art: "flaeche_fehlt", ohneFlaeche: 1, restflaecheVerteilen: false },
          ],
          restflaecheVerteilen: false,
        },
      },
    });
    expect(mockUpdate).toHaveBeenCalledTimes(1);
  });

  it("gives no notes when the areas fit, and none (option unknown) when a read fails", async () => {
    listenErgebnisse.Mieter_Mietverhaeltnisse = {
      data: [
        { id: MV_ID, flaeche: 50, vertragsbeginn: "2020-01-01", vertragsende: null },
        { id: "mv-b", flaeche: 20, vertragsbeginn: "2020-01-01", vertragsende: null },
      ],
      error: null,
    };
    tableResults.Wohnungen = { data: { groesse: 70, restflaeche_verteilen: true }, error: null };
    expect(await vertragsdatenSpeichernAction(vertragsdatenEingabe({ flaeche: 50 }))).toEqual({
      success: true,
      data: { flaechen: { hinweise: [], restflaecheVerteilen: true } },
    });
    tableResults.Wohnungen = { data: null, error: { code: "42501" } };
    expect(await vertragsdatenSpeichernAction(vertragsdatenEingabe({ flaeche: 50 }))).toEqual({ success: true, data: { flaechen: { hinweise: [], restflaecheVerteilen: null } } });
    tableResults.Wohnungen = { data: { groesse: 70 }, error: null };
    listenErgebnisse.Mieter_Mietverhaeltnisse = { data: null, error: { code: "42501" } };
    expect(await vertragsdatenSpeichernAction(vertragsdatenEingabe({ flaeche: 50 }))).toEqual({ success: true, data: { flaechen: { hinweise: [], restflaecheVerteilen: null } } });
  });

  it("accepts the termination party 'vermieter'", async () => {
    await vertragsdatenSpeichernAction(vertragsdatenEingabe({ kuendigungDurch: "vermieter" }));
    expect(mockUpdate).toHaveBeenCalledWith("Mieter_Mietverhaeltnisse", expect.objectContaining({ kuendigung_durch: "vermieter" }));
  });

  it("returns 42501 when the update returns no row (RLS refused the write)", async () => {
    updateErgebnis = { data: [], error: null };
    const result = await vertragsdatenSpeichernAction(vertragsdatenEingabe());
    expect(result).toEqual({ success: false, error: { code: "42501", message: "Für diese Aktion fehlt die Berechtigung (Modul Mieter)." } });
    expect(mockRevalidatePath).not.toHaveBeenCalled();
  });

  it("returns MV003 for a tenant without tenancy and does not update", async () => {
    mieterOhneMietverhaeltnis();
    const result = await vertragsdatenSpeichernAction(vertragsdatenEingabe());
    expect(fehlercode(result)).toBe("MV003");
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it("returns 42501 for a tenant outside the object scope and does not update", async () => {
    mockWohnungIds.mockResolvedValue(["99999999-9999-4999-8999-999999999999"]);
    const result = await vertragsdatenSpeichernAction(vertragsdatenEingabe());
    expect(fehlercode(result)).toBe("42501");
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it("maps a violated CHECK constraint (23514, e.g. end before start) to MV004 with the check message", async () => {
    updateErgebnis = { data: null, error: { code: "23514", message: 'new row violates check constraint "chk_vertragsende"' } };
    const result = await vertragsdatenSpeichernAction(vertragsdatenEingabe());
    expect(result).toEqual({
      success: false,
      error: { code: "MV004", message: "Die Angaben sind nicht zulässig. Bitte prüfen Sie die Daten." },
    });
  });

  it("maps a database error 42501 of the update", async () => {
    updateErgebnis = { data: null, error: { code: "42501", message: "permission denied" } };
    const result = await vertragsdatenSpeichernAction(vertragsdatenEingabe());
    expect(fehlercode(result)).toBe("42501");
  });

  it("logs no contract data or notes", async () => {
    await vertragsdatenSpeichernAction(vertragsdatenEingabe());
    const alleAttribute = JSON.stringify(mockLogAction.mock.calls);
    expect(alleAttribute).not.toContain("Haustiere");
    expect(alleAttribute).not.toContain("2027-12-31");
    expect(alleAttribute).not.toContain(MV_ID);
  });
});

describe("object scope (user restricted to certain houses)", () => {
  const ANDERE_WOHNUNG_ID = "99999999-9999-4999-8999-999999999999";

  it("returns 42501 for reading a tenant outside the scope and does not expose the apartment rent", async () => {
    mockWohnungIds.mockResolvedValue([ANDERE_WOHNUNG_ID]);
    const result = await getMietverhaeltnisUebersichtAction(MIETER_ID);
    expect(result).toEqual({ success: false, error: expect.objectContaining({ code: "42501" }) });
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it("returns 42501 for setzen and entfernen outside the scope, no RPC call", async () => {
    mockWohnungIds.mockResolvedValue([ANDERE_WOHNUNG_ID]);
    const setzen = await mieteSetzenAction(setzenEingabe());
    const entfernen = await mieteEntfernenAction({ mieterId: MIETER_ID, mieteId: MIETE_ID });
    expect(fehlercode(setzen)).toBe("42501");
    expect(fehlercode(entfernen)).toBe("42501");
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it("returns 42501 for vertragsdaten outside the scope, no update", async () => {
    mockWohnungIds.mockResolvedValue([ANDERE_WOHNUNG_ID]);
    const result = await vertragsdatenSpeichernAction(vertragsdatenEingabe());
    expect(fehlercode(result)).toBe("42501");
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it("allows a tenant inside the scope", async () => {
    mockWohnungIds.mockResolvedValue([WOHNUNG_ID]);
    const result = await getMietverhaeltnisUebersichtAction(MIETER_ID);
    expect(result.success).toBe(true);
  });
});

describe("mieterUmzugAction", () => {
  const umzugEingabe = (overrides: Record<string, unknown> = {}) => ({
    mieterId: MIETER_ID,
    wohnungId: NEU_WOHNUNG_ID,
    datum: "2026-04-01",
    miete: 920.5,
    ...overrides,
  });

  it("returns MV001 without database access when not signed in", async () => {
    mockEnsureAuth.mockRejectedValueOnce(new Error("Nicht authentifiziert"));
    const result = await mieterUmzugAction(umzugEingabe());
    expect(result).toEqual({ success: false, error: { code: "MV001", message: "Bitte melden Sie sich erneut an." } });
    expect(mockFrom).not.toHaveBeenCalled();
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it.each(["ansehen", "bearbeiten", "erstellen"])("returns 42501 without the right %s, no database call", async (fehlendeAktion) => {
    mockHasPermission.mockImplementation(async (_modul: string, aktion: string) => aktion !== fehlendeAktion);
    const result = await mieterUmzugAction(umzugEingabe());
    expect(fehlercode(result)).toBe("42501");
    expect(mockHasPermission).toHaveBeenCalledWith("mieter", "ansehen");
    expect(mockHasPermission).toHaveBeenCalledWith("mieter", "bearbeiten");
    expect(mockHasPermission).toHaveBeenCalledWith("mieter", "erstellen");
    expect(mockFrom).not.toHaveBeenCalled();
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it.each([
    ["ungueltige Mieter-ID", { mieterId: "keine-uuid" }],
    ["ungueltige Wohnungs-ID", { wohnungId: "keine-uuid" }],
    ["Wohnungs-ID fehlt", { wohnungId: undefined }],
    ["ungueltiges Datum", { datum: "2026-02-31" }],
    ["Datum ohne Format", { datum: "01.04.2026" }],
    ["Datum vor 1900", { datum: "1899-12-31" }],
    ["Miete mit drei Nachkommastellen", { miete: 10.005 }],
    ["negative Miete", { miete: -1 }],
    ["Miete als Text", { miete: "920" }],
    ["Miete NaN", { miete: Number.NaN }],
  ])("rejects %s with MV004 and does not call the database", async (_label, overrides) => {
    const result = await mieterUmzugAction(umzugEingabe(overrides));
    expect(fehlercode(result)).toBe("MV004");
    expect(mockFrom).not.toHaveBeenCalled();
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it("returns 42501 for a new apartment outside the object scope, no RPC call", async () => {
    mockWohnungIds.mockResolvedValue([WOHNUNG_ID]);
    const result = await mieterUmzugAction(umzugEingabe());
    expect(fehlercode(result)).toBe("42501");
    expect(mockRpc).not.toHaveBeenCalled();
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it("returns 42501 for a tenant outside the object scope, no RPC call", async () => {
    mockWohnungIds.mockResolvedValue([NEU_WOHNUNG_ID]);
    const result = await mieterUmzugAction(umzugEingabe());
    expect(fehlercode(result)).toBe("42501");
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it("returns MV003 for an unknown tenant and does not call the RPC", async () => {
    tableResults.Mieter = { data: null, error: null };
    const result = await mieterUmzugAction(umzugEingabe());
    expect(fehlercode(result)).toBe("MV003");
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it("calls the RPC with exactly the given arguments, including the rent, and revalidates", async () => {
    const result = await mieterUmzugAction(umzugEingabe());
    expect(result).toEqual({ success: true, data: { mietverhaeltnisId: NEU_MV_ID } });
    expect(mockRpc).toHaveBeenCalledWith("mietverhaeltnis_umzug", {
      p_mieter_id: MIETER_ID,
      p_wohnung_id: NEU_WOHNUNG_ID,
      p_datum: "2026-04-01",
      p_miete: 920.5,
    });
    expect(mockRevalidatePath).toHaveBeenCalledWith("/mieter");
    expect(mockRevalidatePath).toHaveBeenCalledWith("/finanzen");
    expect(mockRevalidatePath).toHaveBeenCalledWith("/wohnungen");
  });

  it("sends p_miete as null when no rent is given", async () => {
    const result = await mieterUmzugAction(umzugEingabe({ miete: undefined }));
    expect(result.success).toBe(true);
    expect(mockRpc).toHaveBeenCalledWith("mietverhaeltnis_umzug", {
      p_mieter_id: MIETER_ID,
      p_wohnung_id: NEU_WOHNUNG_ID,
      p_datum: "2026-04-01",
      p_miete: null,
    });

    await mieterUmzugAction(umzugEingabe({ miete: null }));
    expect(mockRpc).toHaveBeenLastCalledWith("mietverhaeltnis_umzug", expect.objectContaining({ p_miete: null }));
  });

  it.each([
    ["MV013", "Das Mietverhältnis hat weitere Mieter. Bitte trennen Sie zuerst den Mieter vom gemeinsamen Mietverhältnis."],
    ["MV004", "Die Eingabe ist ungültig."],
    ["MV007", "Die Wohnung fehlt oder befindet sich im Papierkorb."],
    ["42501", "Für diese Aktion fehlt die Berechtigung (Modul Mieter)."],
  ])("maps database error %s to its fixed message and drops the database text", async (code, message) => {
    rpcErgebnisse.mietverhaeltnis_umzug = { data: null, error: { code, message: "Mieter Max Muster, Miete 920,50", details: "id=abc" } };
    const result = await mieterUmzugAction(umzugEingabe());
    expect(result).toEqual({ success: false, error: { code, message } });
    expect(mockRevalidatePath).not.toHaveBeenCalled();
  });

  it("returns UNBEKANNT when the RPC returns no ID", async () => {
    rpcErgebnisse.mietverhaeltnis_umzug = { data: null, error: null };
    const result = await mieterUmzugAction(umzugEingabe());
    expect(fehlercode(result)).toBe("UNBEKANNT");
  });

  it("logs only the action name, the event and the code, never amounts, dates or IDs", async () => {
    await mieterUmzugAction(umzugEingabe());
    expect(mockLogAction).toHaveBeenCalledWith("mieterUmzug", "success", {});
    const alleAttribute = JSON.stringify(mockLogAction.mock.calls);
    expect(alleAttribute).not.toContain("920");
    expect(alleAttribute).not.toContain("2026-04-01");
    expect(alleAttribute).not.toContain(MIETER_ID);
    expect(alleAttribute).not.toContain(NEU_WOHNUNG_ID);
  });
});

describe("restflaecheVerteilenSetzenAction", () => {
  it("switches the option of the tenant's apartment and returns the notes", async () => {
    tableResults.Wohnungen = { data: { groesse: 70, restflaeche_verteilen: true }, error: null };
    listenErgebnisse.Mieter_Mietverhaeltnisse = {
      data: [
        { id: MV_ID, flaeche: 50, vertragsbeginn: "2020-01-01", vertragsende: null },
        { id: "mv-b", flaeche: null, vertragsbeginn: "2020-01-01", vertragsende: null },
      ],
      error: null,
    };
    const result = await restflaecheVerteilenSetzenAction({ mieterId: MIETER_ID, wert: true });
    expect(result).toEqual({
      success: true,
      data: {
        flaechen: {
          hinweise: [
            { art: "leerstand", flaeche: 50, wohnungsgroesse: 70 },
            { art: "flaeche_fehlt", ohneFlaeche: 1, restflaecheVerteilen: true },
          ],
          restflaecheVerteilen: true,
        },
      },
    });
    expect(mockUpdate).toHaveBeenCalledWith("Wohnungen", { restflaeche_verteilen: true });
    expect(mockUpdateFilter).toHaveBeenCalledWith("id", WOHNUNG_ID);
    expect(mockRevalidatePath).toHaveBeenCalledWith("/wohnungen");
  });

  it("needs the right to edit apartments and writes nothing without it", async () => {
    mockHasPermission.mockImplementation(async (modul: string) => modul !== "wohnungen");
    const result = await restflaecheVerteilenSetzenAction({ mieterId: MIETER_ID, wert: true });
    expect(fehlercode(result)).toBe("42501");
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it("reports 42501 when RLS returns no row, and rejects invalid input without database access", async () => {
    updateErgebnis = { data: [], error: null };
    expect(fehlercode(await restflaecheVerteilenSetzenAction({ mieterId: MIETER_ID, wert: false }))).toBe("42501");
    mockFrom.mockClear();
    expect(fehlercode(await restflaecheVerteilenSetzenAction({ mieterId: MIETER_ID, wert: "ja" } as never))).toBe("MV004");
    expect(fehlercode(await restflaecheVerteilenSetzenAction({ mieterId: "x", wert: true }))).toBe("MV004");
    expect(mockFrom).not.toHaveBeenCalled();
  });

  it("refuses a tenant without tenancy (MV003) before writing", async () => {
    mieterOhneMietverhaeltnis();
    expect(fehlercode(await restflaecheVerteilenSetzenAction({ mieterId: MIETER_ID, wert: true }))).toBe("MV003");
    expect(mockUpdate).not.toHaveBeenCalled();
  });
});

describe("person count (Personen im Haushalt)", () => {
  const PZ_ID = "99999999-9999-4999-8999-999999999999";
  const PZ_ID_2 = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const FREMDER_PZ_ID = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
  const setzen = (overrides: Record<string, unknown> = {}) => ({
    mieterId: MIETER_ID,
    gueltigAb: "2026-03-01",
    anzahl: 3,
    notiz: "Kind geboren",
    ...overrides,
  });
  const zeilen = [
    { personenzahl_id: PZ_ID, gueltig_ab: "2025-01-01", anzahl: 2, notiz: null, quelle: "app" },
    { personenzahl_id: PZ_ID_2, gueltig_ab: "2026-03-01", anzahl: 3, notiz: "Kind geboren", quelle: "app" },
  ];

  beforeEach(() => {
    rpcErgebnisse.get_mietverhaeltnis_personenzahl = { data: zeilen, error: null };
    rpcErgebnisse.mietverhaeltnis_personenzahl_setzen = { data: PZ_ID, error: null };
    rpcErgebnisse.mietverhaeltnis_personenzahl_entfernen = { data: null, error: null };
  });

  describe("personenzahlLadenAction", () => {
    it("reads the history through the RPC and returns it as it is (no revalidation)", async () => {
      const result = await personenzahlLadenAction(MIETER_ID);
      expect(result).toEqual({ success: true, data: zeilen });
      expect(mockRpc).toHaveBeenCalledWith("get_mietverhaeltnis_personenzahl", { p_mietverhaeltnis_id: MV_ID });
      expect(mockRevalidatePath).not.toHaveBeenCalled();
      expect(mockLogAction).toHaveBeenCalledWith("personenzahlLaden", "success", {});
    });

    it("returns an empty list for a tenancy without entries", async () => {
      rpcErgebnisse.get_mietverhaeltnis_personenzahl = { data: [], error: null };
      expect(await personenzahlLadenAction(MIETER_ID)).toEqual({ success: true, data: [] });
    });

    it("returns MV003 for a tenant without tenancy and for an unknown tenant, no RPC call", async () => {
      mieterOhneMietverhaeltnis();
      expect(fehlercode(await personenzahlLadenAction(MIETER_ID))).toBe("MV003");
      tableResults.Mieter = { data: null, error: null };
      expect(fehlercode(await personenzahlLadenAction(MIETER_ID))).toBe("MV003");
      expect(mockRpc).not.toHaveBeenCalled();
    });

    it("returns PZ004 for an invalid ID without database access", async () => {
      expect(fehlercode(await personenzahlLadenAction("kein-uuid"))).toBe("PZ004");
      expect(fehlercode(await personenzahlLadenAction(undefined as never))).toBe("PZ004");
      expect(mockRpc).not.toHaveBeenCalled();
      expect(mockFrom).not.toHaveBeenCalled();
    });

    it("returns MV001 when not signed in and 42501 without the right, no RPC call", async () => {
      mockEnsureAuth.mockRejectedValueOnce(new Error("Nicht authentifiziert"));
      expect(fehlercode(await personenzahlLadenAction(MIETER_ID))).toBe("MV001");
      mockHasPermission.mockResolvedValueOnce(false);
      expect(fehlercode(await personenzahlLadenAction(MIETER_ID))).toBe("42501");
      expect(mockRpc).not.toHaveBeenCalled();
    });

    it.each([
      ["PZ001", "Bitte melden Sie sich erneut an."],
      ["PZ003", "Das Mietverhältnis oder der Eintrag wurde nicht gefunden."],
      ["42501", "Für diese Aktion fehlt die Berechtigung (Modul Mieter)."],
    ])("maps database error %s to a fixed message and drops the database text", async (code, message) => {
      rpcErgebnisse.get_mietverhaeltnis_personenzahl = { data: null, error: { code, message: "PERSONENZAHL_X: Wert Max Muster", details: "key=abc" } };
      expect(await personenzahlLadenAction(MIETER_ID)).toEqual({ success: false, error: { code, message } });
    });

    it("returns UNBEKANNT for an answer of the wrong shape instead of guessing", async () => {
      for (const data of [null, {}, [{ personenzahl_id: PZ_ID, gueltig_ab: "2025-01-01", anzahl: "2" }], [{ personenzahl_id: "x", gueltig_ab: "2025-01-01", anzahl: 2 }]]) {
        rpcErgebnisse.get_mietverhaeltnis_personenzahl = { data, error: null };
        expect(fehlercode(await personenzahlLadenAction(MIETER_ID))).toBe("UNBEKANNT");
      }
    });
  });

  describe("personenzahlSetzenAction", () => {
    it("calls the RPC with exactly the validated values, revalidates and returns the ID", async () => {
      const result = await personenzahlSetzenAction(setzen());
      expect(result).toEqual({ success: true, data: { personenzahlId: PZ_ID } });
      expect(mockRpc).toHaveBeenCalledWith("mietverhaeltnis_personenzahl_setzen", {
        p_mietverhaeltnis_id: MV_ID,
        p_gueltig_ab: "2026-03-01",
        p_anzahl: 3,
        p_notiz: "Kind geboren",
      });
      expect(mockRevalidatePath).toHaveBeenCalledWith("/mieter");
      expect(mockRevalidatePath).toHaveBeenCalledWith("/finanzen");
    });

    it("ignores a tenancy ID sent by the client", async () => {
      await personenzahlSetzenAction({ ...setzen(), mietverhaeltnisId: FREMDE_MIETE_ID, p_mietverhaeltnis_id: FREMDE_MIETE_ID } as never);
      expect(mockRpc).toHaveBeenCalledWith("mietverhaeltnis_personenzahl_setzen", expect.objectContaining({ p_mietverhaeltnis_id: MV_ID }));
    });

    it("returns MV003 for a tenant without tenancy and does not call the RPC", async () => {
      mieterOhneMietverhaeltnis();
      expect(fehlercode(await personenzahlSetzenAction(setzen()))).toBe("MV003");
      expect(mockRpc).not.toHaveBeenCalled();
      expect(mockRevalidatePath).not.toHaveBeenCalled();
    });

    it("trims the note and sends null for a missing or empty note; 0 and 99 are valid", async () => {
      await personenzahlSetzenAction(setzen({ notiz: "  Auszug Kind  ", anzahl: 0 }));
      expect(mockRpc).toHaveBeenLastCalledWith("mietverhaeltnis_personenzahl_setzen", expect.objectContaining({ p_notiz: "Auszug Kind", p_anzahl: 0 }));
      await personenzahlSetzenAction(setzen({ notiz: "   ", anzahl: 99 }));
      expect(mockRpc).toHaveBeenLastCalledWith("mietverhaeltnis_personenzahl_setzen", expect.objectContaining({ p_notiz: null, p_anzahl: 99 }));
      await personenzahlSetzenAction({ mieterId: MIETER_ID, gueltigAb: "2026-03-01", anzahl: 1 });
      expect(mockRpc).toHaveBeenLastCalledWith("mietverhaeltnis_personenzahl_setzen", expect.objectContaining({ p_notiz: null }));
    });

    it.each([
      ["tenant ID no UUID", { mieterId: "x" }],
      ["date missing", { gueltigAb: undefined }],
      ["date not ISO", { gueltigAb: "01.03.2026" }],
      ["date not a real day", { gueltigAb: "2026-02-30" }],
      ["date before 1900", { gueltigAb: "1899-12-31" }],
      ["date after 2100", { gueltigAb: "2101-01-01" }],
      ["count negative", { anzahl: -1 }],
      ["count above 99", { anzahl: 100 }],
      ["count a fraction", { anzahl: 2.5 }],
      ["count a string", { anzahl: "3" }],
      ["count NaN", { anzahl: Number.NaN }],
      ["count missing", { anzahl: undefined }],
      ["note not a string", { notiz: 5 }],
      ["note above 500 characters", { notiz: "x".repeat(501) }],
    ])("rejects %s with PZ004 and no RPC call", async (_name, overrides) => {
      expect(await personenzahlSetzenAction(setzen(overrides))).toEqual({
        success: false,
        error: { code: "PZ004", message: "Die Eingabe ist ungültig. Bitte prüfen Sie das Datum und die Anzahl der Personen (0 bis 99)." },
      });
      expect(mockRpc).not.toHaveBeenCalled();
      expect(mockRevalidatePath).not.toHaveBeenCalled();
    });

    it("accepts a note of exactly 500 characters", async () => {
      expect((await personenzahlSetzenAction(setzen({ notiz: "x".repeat(500) }))).success).toBe(true);
    });

    it("requires bearbeiten AND ansehen: a missing right gives 42501 and no RPC call", async () => {
      for (const fehlend of ["bearbeiten", "ansehen"]) {
        mockHasPermission.mockImplementation(async (_modul: string, aktion: string) => aktion !== fehlend);
        expect(fehlercode(await personenzahlSetzenAction(setzen()))).toBe("42501");
      }
      expect(mockRpc).not.toHaveBeenCalled();
    });

    it("returns MV001 without database access when not signed in", async () => {
      mockEnsureAuth.mockRejectedValueOnce(new Error("Nicht authentifiziert"));
      expect(fehlercode(await personenzahlSetzenAction(setzen()))).toBe("MV001");
      expect(mockRpc).not.toHaveBeenCalled();
    });

    it.each([
      ["PZ001", "Bitte melden Sie sich erneut an."],
      ["PZ003", "Das Mietverhältnis oder der Eintrag wurde nicht gefunden."],
      ["PZ004", "Die Eingabe ist ungültig. Bitte prüfen Sie das Datum und die Anzahl der Personen (0 bis 99)."],
      ["42501", "Für diese Aktion fehlt die Berechtigung (Modul Mieter)."],
    ])("maps database error %s to a fixed message, drops the database text and does not revalidate", async (code, message) => {
      rpcErgebnisse.mietverhaeltnis_personenzahl_setzen = { data: null, error: { code, message: "PERSONENZAHL_X: Kind geboren, Max Muster", details: "key=abc" } };
      expect(await personenzahlSetzenAction(setzen())).toEqual({ success: false, error: { code, message } });
      expect(mockRevalidatePath).not.toHaveBeenCalled();
    });

    it("returns UNBEKANNT when the RPC answers without an ID, and logs only the action name, the event and the code", async () => {
      rpcErgebnisse.mietverhaeltnis_personenzahl_setzen = { data: null, error: null };
      expect(fehlercode(await personenzahlSetzenAction(setzen()))).toBe("UNBEKANNT");
      rpcErgebnisse.mietverhaeltnis_personenzahl_setzen = { data: PZ_ID, error: null };
      mockLogAction.mockClear();
      await personenzahlSetzenAction(setzen());
      expect(mockLogAction).toHaveBeenCalledWith("personenzahlSetzen", "success", {});
      const alleAttribute = JSON.stringify(mockLogAction.mock.calls);
      expect(alleAttribute).not.toContain("Kind geboren");
      expect(alleAttribute).not.toContain(MV_ID);
    });
  });

  describe("personenzahlEntfernenAction", () => {
    const eingabe = (personenzahlId = PZ_ID) => ({ mieterId: MIETER_ID, personenzahlId });

    it("removes an entry of the tenancy history through the RPC and revalidates", async () => {
      expect(await personenzahlEntfernenAction(eingabe())).toEqual({ success: true, data: undefined });
      expect(mockRpc).toHaveBeenCalledWith("get_mietverhaeltnis_personenzahl", { p_mietverhaeltnis_id: MV_ID });
      expect(mockRpc).toHaveBeenCalledWith("mietverhaeltnis_personenzahl_entfernen", { p_eintrag_id: PZ_ID });
      expect(mockRevalidatePath).toHaveBeenCalledWith("/mieter");
    });

    it("returns MV003 for an entry of another tenancy and does not remove it", async () => {
      expect(fehlercode(await personenzahlEntfernenAction(eingabe(FREMDER_PZ_ID)))).toBe("MV003");
      expect(mockRpc).not.toHaveBeenCalledWith("mietverhaeltnis_personenzahl_entfernen", expect.anything());
      expect(mockRevalidatePath).not.toHaveBeenCalled();
    });

    it("returns MV003 for a tenant without tenancy, no RPC call", async () => {
      mieterOhneMietverhaeltnis();
      expect(fehlercode(await personenzahlEntfernenAction(eingabe()))).toBe("MV003");
      expect(mockRpc).not.toHaveBeenCalled();
    });

    it("rejects invalid IDs with PZ004 and no database access", async () => {
      expect(fehlercode(await personenzahlEntfernenAction({ mieterId: MIETER_ID, personenzahlId: "x" }))).toBe("PZ004");
      expect(fehlercode(await personenzahlEntfernenAction({ mieterId: "x", personenzahlId: PZ_ID }))).toBe("PZ004");
      expect(fehlercode(await personenzahlEntfernenAction(undefined as never))).toBe("PZ004");
      expect(mockRpc).not.toHaveBeenCalled();
      expect(mockFrom).not.toHaveBeenCalled();
    });

    it("requires bearbeiten AND ansehen: a missing right gives 42501 and no RPC call", async () => {
      mockHasPermission.mockImplementation(async (_modul: string, aktion: string) => aktion === "ansehen");
      expect(fehlercode(await personenzahlEntfernenAction(eingabe()))).toBe("42501");
      mockHasPermission.mockImplementation(async (_modul: string, aktion: string) => aktion === "bearbeiten");
      expect(fehlercode(await personenzahlEntfernenAction(eingabe()))).toBe("42501");
      expect(mockRpc).not.toHaveBeenCalled();
    });

    it("maps PZ003 from the removal to its fixed message and does not revalidate", async () => {
      rpcErgebnisse.mietverhaeltnis_personenzahl_entfernen = { data: null, error: { code: "PZ003", message: "PERSONENZAHL_NICHT_GEFUNDEN: Eintrag nicht gefunden." } };
      expect(await personenzahlEntfernenAction(eingabe())).toEqual({
        success: false,
        error: { code: "PZ003", message: "Das Mietverhältnis oder der Eintrag wurde nicht gefunden." },
      });
      expect(mockRevalidatePath).not.toHaveBeenCalled();
    });
  });
});
