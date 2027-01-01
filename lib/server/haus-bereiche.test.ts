/** @jest-environment node */

import { hasPermission } from "@/lib/permissions";
import { requireAuthenticatedUser } from "@/lib/server/route-access";
import { ladeHausAbrechnungen, ladeHausFinanzen, ladeHausFinanzverlauf, ladeHausKautionen, ladeHausVertraege, ladeHausZaehler, ladeWohnungFinanzen } from "./haus-bereiche";

jest.mock("@/lib/server/route-access", () => ({ requireAuthenticatedUser: jest.fn() }));
jest.mock("@/utils/date-calculations", () => ({
  ...jest.requireActual("@/utils/date-calculations"),
  getTodayISOString: () => "2026-12-31",
}));

const HAUS = "d1000000-0000-0000-0000-000000000001";
type Ergebnis = { data: unknown; error: unknown };

/** Abfrage-Attrappe: merkt sich die Filter und löst zum Ergebnis auf. */
function anmelden(ergebnis: Ergebnis) {
  const filter: [string, ...unknown[]][] = [];
  const kette: Record<string, unknown> = {};
  for (const methode of ["select", "eq", "gte", "lte", "order", "limit", "range"]) {
    kette[methode] = (...args: unknown[]) => {
      filter.push([methode, ...args]);
      return kette;
    };
  }
  kette.then = (ok: (e: Ergebnis) => unknown) => Promise.resolve(ergebnis).then(ok);
  const from = jest.fn(() => kette);
  const rpc = jest.fn(() => kette);
  (requireAuthenticatedUser as jest.Mock).mockResolvedValue({ supabase: { from, rpc }, user: { id: "u1" } });
  return { from, rpc, filter };
}
const nurOhne = (gesperrt: string) => (hasPermission as jest.Mock).mockImplementation(async (modul: string) => modul !== gesperrt);

beforeEach(() => {
  jest.clearAllMocks();
  (hasPermission as jest.Mock).mockResolvedValue(true);
});
afterEach(() => jest.restoreAllMocks());

const LADER = [
  { name: "Finanzen", modul: "finanzen", laden: ladeHausFinanzen, filter: ["eq", "Wohnungen.haus_id", HAUS] },
  { name: "Finanzverlauf", modul: "finanzen", laden: ladeHausFinanzverlauf, filter: ["eq", "Wohnungen.haus_id", HAUS] },
  { name: "Abrechnungen", modul: "betriebskosten", laden: ladeHausAbrechnungen, filter: ["eq", "haeuser_id", HAUS] },
  { name: "Zähler", modul: "zaehler", laden: ladeHausZaehler, filter: ["eq", "Wohnungen.haus_id", HAUS] },
  { name: "Verträge", modul: "mieter", laden: ladeHausVertraege, filter: ["eq", "Wohnungen.haus_id", HAUS] },
];

describe.each(LADER)("Haus-Bereich $name", ({ modul, laden, filter }) => {
  it("fragt ohne Leserecht des Moduls nichts ab", async () => {
    nurOhne(modul);
    const db = anmelden({ data: [], error: null });
    await expect(laden(HAUS)).resolves.toEqual({ status: "keinZugriff" });
    expect(db.from).not.toHaveBeenCalled();
    expect(db.rpc).not.toHaveBeenCalled();
  });

  it("schränkt auf das Haus ein", async () => {
    const db = anmelden({ data: [], error: null });
    await expect(laden(HAUS)).resolves.toMatchObject({ status: "ok" });
    expect(db.filter).toContainEqual(filter);
  });

  it("meldet einen Ladefehler statt leerer Daten", async () => {
    jest.spyOn(console, "error").mockImplementation(() => {});
    anmelden({ data: null, error: { message: "kaputt" } });
    await expect(laden(HAUS)).resolves.toEqual({ status: "fehler" });
  });
});

describe("nur eine Wohnung", () => {
  it.each([
    ["Finanzen", ladeHausFinanzen],
    ["Zähler", ladeHausZaehler],
    ["Verträge", ladeHausVertraege],
    ["Karte Finanzen", ladeWohnungFinanzen],
  ])("%s: filtert auf Haus und Wohnung, ohne Wohnung nur auf das Haus", async (_name, laden) => {
    const db = anmelden({ data: [], error: null });
    await laden(HAUS, "w1");
    expect(db.filter).toContainEqual(["eq", "Wohnungen.haus_id", HAUS]);
    expect(db.filter).toContainEqual(["eq", "wohnung_id", "w1"]);
  });

  it("gibt der Karte die vier neuesten Buchungen, aber die Summen aller", async () => {
    anmelden({
      data: Array.from({ length: 6 }, (_, i) => ({ id: `f${i}`, name: "Miete", datum: "2026-12-01", betrag: 100, ist_einnahmen: true, Wohnungen: { name: "EG" } })),
      error: null,
    });
    const ergebnis = await ladeWohnungFinanzen(HAUS, "w1");
    if (ergebnis.status !== "ok") throw new Error(ergebnis.status);
    expect(ergebnis.daten.buchungen.map((b) => b.id)).toEqual(["f0", "f1", "f2", "f3"]);
    expect(ergebnis.daten.einnahmen.at(-1)).toBe(600);
  });
});

describe("Inhalte", () => {
  const buchungen = [
    { id: "f1", name: "Miete", datum: "2026-12-01", betrag: "900.50", ist_einnahmen: true, Wohnungen: { name: "EG" } },
    { id: "f2", name: null, datum: "2026-12-03", betrag: 100, ist_einnahmen: false, Wohnungen: [{ name: "EG" }] },
  ];

  it("trennt Einnahmen und Ausgaben und endet mit dem laufenden Monat", async () => {
    const db = anmelden({ data: buchungen, error: null });
    const ergebnis = await ladeHausFinanzen(HAUS);
    if (ergebnis.status !== "ok") throw new Error(ergebnis.status);
    expect(ergebnis.daten.einnahmen.at(-1)).toBe(900.5);
    expect(ergebnis.daten.ausgaben.at(-1)).toBe(100);
    expect(ergebnis.daten.buchungen[1]).toMatchObject({ name: "Ohne Bezeichnung", einnahme: false, wohnung: "EG" });
    expect(db.filter).toContainEqual(["gte", "datum", "2026-01-01"]);
    expect(db.filter).toContainEqual(["lte", "datum", "2026-12-31"]);
  });

  it("gibt der Übersicht nur die Monatssummen, keine einzelnen Buchungen", async () => {
    anmelden({ data: buchungen, error: null });
    const ergebnis = await ladeHausFinanzverlauf(HAUS);
    if (ergebnis.status !== "ok") throw new Error(ergebnis.status);
    expect(Object.keys(ergebnis.daten).sort()).toEqual(["ausgaben", "einnahmen", "hatBuchungen", "monate"]);
    expect(ergebnis.daten).toMatchObject({ hatBuchungen: true });
    expect(ergebnis.daten.einnahmen.at(-1)).toBe(900.5);
  });

  const zaehler = [
    { id: "z2", custom_id: null, zaehler_typ: "strom", einheit: "kWh", ist_aktiv: false, Wohnungen: { id: "w2", name: "OG 10" }, Zaehler_Ablesungen: [] },
    { id: "z1", custom_id: "K1", zaehler_typ: "kaltwasser", einheit: "m³", ist_aktiv: null, Wohnungen: { id: "w1", name: "OG 2" }, Zaehler_Ablesungen: [{ ablese_datum: "2026-01-02", zaehlerstand: "12.5" }] },
  ];

  it("sortiert Zähler nach Wohnung und nennt die letzte Ablesung", async () => {
    anmelden({ data: zaehler, error: null });
    await expect(ladeHausZaehler(HAUS)).resolves.toMatchObject({
      daten: [
        { id: "z1", aktiv: true, wohnung: { id: "w1", name: "OG 2" }, letzteAblesung: { datum: "2026-01-02", stand: 12.5 } },
        { id: "z2", aktiv: false, letzteAblesung: null },
      ],
    });
  });

  it("nennt ohne wohnungen:ansehen keine Wohnung", async () => {
    nurOhne("wohnungen");
    anmelden({ data: zaehler, error: null });
    expect(JSON.stringify(await ladeHausZaehler(HAUS))).not.toMatch(/OG|w1/);
    anmelden({ data: buchungen, error: null });
    expect(JSON.stringify(await ladeHausFinanzen(HAUS))).not.toContain("EG");
  });
});

describe("ladeHausKautionen", () => {
  const zeile = { kautionId: "k1", mieterId: "m1", mieterName: null, wohnungId: "w1", wohnungName: "EG", zustand: "offen" };

  it("fragt ohne kautionen:ansehen nichts ab", async () => {
    nurOhne("kautionen");
    const db = anmelden({ data: [zeile], error: null });
    await expect(ladeHausKautionen(HAUS)).resolves.toEqual({ status: "keinZugriff" });
    expect(db.rpc).not.toHaveBeenCalled();
  });

  it("lädt die Kautionen des Hauses und nennt die Wohnung nur mit deren Leserecht", async () => {
    const db = anmelden({ data: [zeile], error: null });
    const rest = { kautionId: "k1", mieterId: "m1", mieterName: "Ohne Namen", zustand: "offen" };
    await expect(ladeHausKautionen(HAUS)).resolves.toEqual({ status: "ok", daten: [{ ...rest, wohnung: { id: "w1", name: "EG" } }] });
    expect(db.rpc).toHaveBeenCalledWith("get_haus_kautionen", { p_haus_id: HAUS });
    nurOhne("wohnungen");
    await expect(ladeHausKautionen(HAUS)).resolves.toEqual({ status: "ok", daten: [{ ...rest, wohnung: null }] });
  });

  it("meldet einen Ladefehler statt leerer Daten", async () => {
    jest.spyOn(console, "error").mockImplementation(() => {});
    anmelden({ data: null, error: { code: "42501" } });
    await expect(ladeHausKautionen(HAUS)).resolves.toEqual({ status: "fehler" });
  });
});
