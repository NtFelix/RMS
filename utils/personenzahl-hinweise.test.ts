import { auszugHinweise, personenzahlHinweisTexte, vertragswechselHinweis, type PersonenzahlHinweis } from "./personenzahl-hinweise";

// Synthetic placeholder data only
const START = "2025-01-01";
const ENDE = "2025-12-31";
const bleibt = { einzug: "2023-01-01", auszug: null };
const geht = (auszug: string) => ({ einzug: "2023-01-01", auszug });
const ab = (gueltig_ab: string, anzahl: number) => ({ gueltig_ab, anzahl });

describe("auszugHinweise", () => {
  const pruefe = (aufenthalte: Parameters<typeof auszugHinweise>[1], verlauf: Parameters<typeof auszugHinweise>[2]) =>
    auszugHinweise("M", aufenthalte, verlauf, START, ENDE);

  it("reports the day after the move-out and the number that still counts", () => {
    expect(pruefe([bleibt, geht("2025-06-30")], [ab("2025-01-01", 3)])).toEqual([{ art: "auszug", mieter: "M", ab: "2025-07-01", anzahl: 3 }]);
  });

  it("reports a move-out on the day an entry starts", () => {
    expect(pruefe([bleibt, geht("2025-06-30")], [ab("2025-06-30", 3)])).toHaveLength(1);
  });

  it("reports a move-out before the period while the entry still counts", () => {
    expect(pruefe([bleibt, geht("2024-03-31")], [ab("2024-01-01", 3)])).toEqual([{ art: "auszug", mieter: "M", ab: "2024-04-01", anzahl: 3 }]);
  });

  it.each([
    ["a new entry on the day after the move-out", [bleibt, geht("2025-06-30")], [ab("2025-01-01", 3), ab("2025-07-01", 3)]],
    ["an entry that starts after the move-out only", [bleibt, geht("2025-06-30")], [ab("2025-09-01", 3)]],
    ["a move-out before the period with a newer entry by its start", [bleibt, geht("2024-03-31")], [ab("2024-01-01", 3), ab("2025-01-01", 2)]],
    ["a move-out on the last day of the period", [bleibt, geht("2025-12-31")], [ab("2025-01-01", 3)]],
    ["everybody moving out", [geht("2025-06-30"), geht("2025-06-30")], [ab("2025-01-01", 3)]],
    ["a successor on the next day", [bleibt, geht("2025-06-30"), { einzug: "2025-07-01", auszug: null }], [ab("2025-01-01", 3)]],
    ["an entry of 0 persons", [bleibt, geht("2025-06-30")], [ab("2025-01-01", 0)]],
    ["no move-out", [bleibt, bleibt], [ab("2025-01-01", 3)]],
  ])("has nothing to report for %s", (_name, aufenthalte, verlauf) => {
    expect(pruefe(aufenthalte, verlauf)).toEqual([]);
  });
});

describe("vertragswechselHinweis", () => {
  const wechsel = [
    { mietverhaeltnisId: "alt", ab: "2023-01-01", bis: "2025-06-30" },
    { mietverhaeltnisId: "neu", ab: "2025-07-01", bis: null },
  ];
  const pruefe = (verlaeufe: Record<string, { gueltig_ab: string; anzahl: number }[]>, abschnitte = wechsel) =>
    vertragswechselHinweis("M", "neu", abschnitte, new Map(Object.entries(verlaeufe)), START, ENDE);

  it("reports entries of the former tenancy from their first day in the period", () => {
    expect(pruefe({ alt: [ab("2024-01-01", 3)] })).toEqual({ art: "vertragswechsel", mieter: "M", ab: "2025-01-01" });
    expect(pruefe({ alt: [ab("2025-03-01", 3)] })).toEqual({ art: "vertragswechsel", mieter: "M", ab: "2025-03-01" });
  });

  it("reports it also when the new tenancy has entries from the change only (the months before count the rows)", () => {
    expect(pruefe({ alt: [ab("2024-01-01", 3)], neu: [ab("2025-07-01", 3)] })).toMatchObject({ ab: "2025-01-01" });
  });

  it("has nothing to report when the new entries reach back, without former entries, or when none applied in the period", () => {
    expect(pruefe({ alt: [ab("2024-01-01", 3)], neu: [ab("2025-01-01", 3)] })).toBeNull();
    expect(pruefe({ neu: [ab("2025-07-01", 3)] })).toBeNull();
    expect(pruefe({ alt: [ab("2025-07-01", 3)] })).toBeNull();
    expect(pruefe({ alt: [ab("2023-01-01", 3)] }, [{ ...wechsel[0], bis: "2024-12-31" }, { ...wechsel[1], ab: "2025-01-01" }])).toBeNull();
  });
});

describe("personenzahlHinweisTexte", () => {
  const alle: PersonenzahlHinweis[] = [
    { art: "nicht_geladen" },
    { art: "kein_recht" },
    { art: "ungueltig", mieter: "Test Eins" },
    { art: "auszug", mieter: "Test Zwei", ab: "2025-07-01", anzahl: 1 },
    { art: "vertragswechsel", mieter: "Test Drei", ab: "2025-01-01" },
  ];

  it("has one text per note, with German dates and the singular", () => {
    const texte = personenzahlHinweisTexte(alle, ["pro Mieter"]);
    expect(texte).toHaveLength(5);
    expect(texte[0]).toContain("konnten nicht geladen werden");
    expect(texte[1]).toContain("fehlt das Recht");
    expect(texte[2]).toContain("Test Eins");
    expect(texte[3]).toMatch(/Test Zwei.*ab 1\.7\.2025 weiter 1 Person,/);
    expect(texte[4]).toMatch(/Test Drei.*ab 1\.1\.2025 erfassen/);
  });

  it("drops duplicates", () => {
    expect(personenzahlHinweisTexte([alle[0], alle[0]], ["pro Mieter"])).toHaveLength(1);
  });

  it("shows the notes only if a cost item is split pro Mieter (old spelling included)", () => {
    expect(personenzahlHinweisTexte(alle, ["pro Fläche", "nach Rechnung", null])).toEqual([]);
    expect(personenzahlHinweisTexte(alle, ["pro Fläche", "pro person"])).toHaveLength(5);
    expect(personenzahlHinweisTexte(alle, null)).toEqual([]);
    expect(personenzahlHinweisTexte(undefined, ["pro Mieter"])).toEqual([]);
  });
});
