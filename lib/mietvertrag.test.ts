import { mieterAm, vertragsStand, vertragsVerlauf, zuHausVertrag, type VertragZeile } from "./mietvertrag";

const HEUTE = "2027-01-01";
const person = (name: string) => ({ typ: "natuerlich", vorname: null, nachname: name }) as never;
const zuordnung = (id: string, name: string, gueltig_ab: string, extra: { gueltig_bis?: string; vertrag?: string; auszug?: string } = {}) => ({
  gueltig_ab,
  gueltig_bis: extra.gueltig_bis ?? null,
  Mieter: { id, mietverhaeltnis_id: extra.vertrag ?? "v1", auszug: extra.auszug ?? null, person: person(name) },
});
const zeile = (werte: Partial<VertragZeile> = {}): VertragZeile => ({
  id: "v1", vertragsbeginn: "2024-01-01", vertragsende: null, befristet_bis: null, kuendigung_eingang_am: null, kuendigung_zum: null,
  flaeche: null, vertrag_dokument_id: null, Mieter_Mietverhaeltnisse_Mieten: [], Mieter_Mietverhaeltnis_Zuordnungen: [], ...werte,
});

it.each<[Partial<VertragZeile>, string, string]>([
  [{}, "laeuft", "Unbefristet"],
  [{ befristet_bis: "2027-06-30" }, "befristet", "Befristet bis 30.06.2027"],
  [{ befristet_bis: "2027-06-30", kuendigung_zum: "2027-03-31" }, "endet", "Gekündigt zum 31.03.2027"],
  [{ kuendigung_eingang_am: "2026-12-20" }, "endet", "Gekündigt"],
  [{ vertragsende: HEUTE }, "endet", "Endet am 01.01.2027"],
  [{ vertragsende: "2026-12-31", kuendigung_zum: "2026-12-31" }, "beendet", "Beendet am 31.12.2026"],
  [{ vertragsbeginn: "2027-02-01" }, "beginnt", "Beginnt am 01.02.2027"],
])("Stand für %j ist %s", (werte, art, text) => {
  expect(vertragsStand(zeile(werte), HEUTE)).toEqual({ art, text });
});

describe("zuHausVertrag", () => {
  it("nennt die heute gültige Miete, nicht die geplante, und ohne Eintrag keine", () => {
    const miete = (gueltig_ab: string, betrag: string) => ({ gueltig_ab, betrag, grund: null });
    const v = zuHausVertrag(zeile({ Mieter_Mietverhaeltnisse_Mieten: [miete("2024-01-01", "1100.50"), miete("2027-02-01", "1250"), miete("2026-01-01", "1200")] }), HEUTE);
    expect(v.miete).toBe(1200);
    expect(v.mieten.map((m) => m.betrag)).toEqual([1250, 1200, 1100.5]);
    expect(zuHausVertrag(zeile(), HEUTE).miete).toBeNull();
  });

  it("nimmt den Auszug nur für den heutigen Vertrag der Person, sonst das Ende der Zuordnung", () => {
    const v = zuHausVertrag(
      zeile({
        Mieter_Mietverhaeltnis_Zuordnungen: [
          zuordnung("m3", "Kim Test", "2026-05-01"),
          zuordnung("m1", "Erika Muster", "2024-01-01", { auszug: "2025-03-31" }),
          zuordnung("m2", "Max Beispiel", "2024-01-01", { gueltig_bis: "2025-12-31", vertrag: "v2", auszug: "2027-09-30" }),
        ],
      }),
      HEUTE,
    );
    expect(v.mieter).toEqual([
      { id: "m1", name: "Erika Muster", seit: "2024-01-01", bis: "2025-03-31", zugeordnet: true },
      { id: "m2", name: "Max Beispiel", seit: "2024-01-01", bis: "2025-12-31", zugeordnet: false },
      { id: "m3", name: "Kim Test", seit: "2026-05-01", bis: null, zugeordnet: true },
    ]);
    expect(mieterAm(v, HEUTE).map((m) => m.id)).toEqual(["m3"]);
  });

  it("zählt jemanden, der zurückkam, einmal und ab dem ersten Mal", () => {
    const v = zuHausVertrag(
      zeile({ Mieter_Mietverhaeltnis_Zuordnungen: [zuordnung("m1", "Erika Muster", "2026-01-01"), zuordnung("m1", "Erika Muster", "2024-01-01", { gueltig_bis: "2025-01-31" })] }),
      HEUTE,
    );
    expect(v.mieter).toEqual([expect.objectContaining({ seit: "2024-01-01", bis: null })]);
  });
});

it("ordnet den Verlauf zeitlich, mit heute dazwischen und ohne doppeltes Ende", () => {
  const v = zuHausVertrag(
    zeile({
      vertragsende: "2027-03-31", kuendigung_zum: "2027-03-31", kuendigung_eingang_am: "2026-12-20",
      Mieter_Mietverhaeltnisse_Mieten: [{ gueltig_ab: "2024-01-01", betrag: 1000, grund: null }, { gueltig_ab: "2026-01-01", betrag: 1100, grund: null }],
      Mieter_Mietverhaeltnis_Zuordnungen: [zuordnung("m1", "Erika Muster", "2024-01-01", { auszug: "2027-03-31" }), zuordnung("m2", "Max Beispiel", "2025-05-01")],
    }),
    HEUTE,
  );
  expect(vertragsVerlauf(v, HEUTE).map((e) => [e.datum, e.titel, e.miete])).toEqual([
    ["2024-01-01", "Vertragsbeginn", 1000],
    ["2025-05-01", "Max Beispiel kommt dazu", undefined],
    ["2026-01-01", "Neue Miete", 1100],
    ["2026-12-20", "Kündigung eingegangen", undefined],
    [HEUTE, "Heute", undefined],
    ["2027-03-31", "Vertragsende", undefined],
  ]);
});
