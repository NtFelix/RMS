import { einnahmenProMonat, letzteJahre, letzteMonate, verbrauchProJahr, verlaufBeginn } from "./haus-verlauf";

describe("letzteMonate", () => {
  it("liefert 12 Monate bis zum aktuellen, ältester zuerst, über den Jahreswechsel", () => {
    const monate = letzteMonate("2026-02-10");
    expect(monate).toHaveLength(12);
    expect(monate[0].schluessel).toBe("2025-03");
    expect(monate[11].schluessel).toBe("2026-02");
    expect(monate[9].schluessel).toBe("2025-12");
  });

  it("setzt den Stichtag auf den Monatsletzten, im laufenden Monat auf heute", () => {
    const monate = letzteMonate("2024-03-10", 3);
    expect(monate.map((m) => m.stichtag)).toEqual(["2024-01-31", "2024-02-29", "2024-03-10"]);
  });

  it("nennt den ersten Tag des ältesten Monats als Beginn", () => {
    expect(verlaufBeginn(letzteMonate("2026-12-19"))).toBe("2026-01-01");
  });
});

describe("einnahmenProMonat", () => {
  const monate = letzteMonate("2026-12-19", 3); // Okt–Dez

  it("summiert je Monat und ignoriert fremde Monate und fehlende Daten", () => {
    const summen = einnahmenProMonat(
      [
        { datum: "2026-10-01", betrag: 100 },
        { datum: "2026-10-15", betrag: "50.5" },
        { datum: "2026-12-03", betrag: 700 },
        { datum: "2026-09-30", betrag: 999 },
        { datum: null, betrag: 5 },
        { datum: "2026-11-02", betrag: null },
      ],
      monate,
    );
    expect(summen).toEqual([150.5, 0, 700]);
  });
});

describe("letzteJahre", () => {
  it("liefert die letzten Jahre bis zum aktuellen, ältestes zuerst", () => {
    expect(letzteJahre("2026-12-20", 4)).toEqual([2023, 2024, 2025, 2026]);
  });
});

describe("verbrauchProJahr", () => {
  it("summiert je Kalenderjahr und ignoriert andere Jahre und fehlende Daten", () => {
    const summen = verbrauchProJahr(
      [
        { ablese_datum: "2024-12-31", verbrauch: 10 },
        { ablese_datum: "2024-06-30", verbrauch: "5.5" },
        { ablese_datum: "2026-01-01", verbrauch: 7 },
        { ablese_datum: "2019-01-01", verbrauch: 999 },
        { ablese_datum: null, verbrauch: 3 },
        { ablese_datum: "31.12.2025", verbrauch: null },
      ],
      [2024, 2025, 2026],
    );
    expect(summen).toEqual([15.5, 0, 7]);
  });
});
