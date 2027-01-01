import { kautionenKennzahlen, kautionenZuErledigen, mieterOhneKaution, offenerBetrag, type HausKaution } from "./haus-kautionen";

const kaution = (extra: Partial<HausKaution>): HausKaution => ({
  kautionId: "k", mieterId: "m", mieterName: "Erika Muster", wohnung: { id: "w1", name: "EG" }, mietverhaeltnisId: null, istAktuell: true,
  kautionsart: "barkaution", sollBetrag: 1000, eingezahlt: 1000, kontostand: 1000, mietende: null, zustand: "verwahrt", frist: "keine", einbehaltSeit: null, ...extra,
});
const mieter = (id: string, einzug: string | null = "2024-01-01", mietverhaeltnisId: string | null = null) => ({ id, name: `Mieter ${id}`, einzug, mietverhaeltnisId });
const wohnung = (...aktuelleMieter: ReturnType<typeof mieter>[]) => [{ id: "w1", name: "EG", aktuelleMieter }];

describe("kautionenKennzahlen", () => {
  it("zählt Bürgschaften nicht als verwahrt und rechnet in Cent", () => {
    expect(
      kautionenKennzahlen([
        kaution({ kontostand: 0.1 }),
        kaution({ kontostand: 0.2, eingezahlt: 0.2, sollBetrag: 0.5, zustand: "teilweise" }),
        kaution({ kautionsart: "buergschaft", kontostand: 0, eingezahlt: 0, sollBetrag: 2000, zustand: "dokumentiert" }),
        kaution({ kontostand: 300, zustand: "in_rueckzahlung", mietende: "2026-11-30" }),
      ]),
    ).toEqual({ verwahrt: { betrag: 300.3, anzahl: 3 }, offen: { betrag: 0.3, anzahl: 1 }, abzurechnen: { betrag: 300, anzahl: 1 } });
  });

  it("nennt nach einer Überzahlung keinen negativen Rest", () => {
    expect(offenerBetrag({ sollBetrag: 1000, eingezahlt: 1200 })).toBe(0);
  });
});

it("stellt den längsten Auszug nach vorn und danach fehlende Zahlungen", () => {
  const ids = kautionenZuErledigen([
    kaution({ kautionId: "fertig" }),
    kaution({ kautionId: "offen", zustand: "offen" }),
    kaution({ kautionId: "spaet", zustand: "in_rueckzahlung", mietende: "2026-12-31" }),
    kaution({ kautionId: "frueh", zustand: "in_rueckzahlung", mietende: "2026-06-30" }),
    kaution({ kautionId: "zu", zustand: "abgeschlossen" }),
  ]).map((k) => k.kautionId);
  expect(ids).toEqual(["frueh", "spaet", "offen"]);
});

describe("mieterOhneKaution", () => {
  it("fasst einen Vertrag zusammen und nimmt die zuerst eingezogene Person", () => {
    expect(mieterOhneKaution(wohnung(mieter("b", "2025-01-01", "v1"), mieter("a", "2024-01-01", "v1"), mieter("c")), [])).toEqual([
      { mieterId: "a", namen: ["Mieter a", "Mieter b"], wohnung: { id: "w1", name: "EG" } },
      { mieterId: "c", namen: ["Mieter c"], wohnung: { id: "w1", name: "EG" } },
    ]);
  });

  it("hält einen Vertrag mit der Kaution einer Person für versorgt", () => {
    const k = kaution({ mieterId: "a", mietverhaeltnisId: "v1" });
    expect(mieterOhneKaution(wohnung(mieter("a", "2024-01-01", "v1"), mieter("b", "2024-01-01", "v1")), [k])).toEqual([]);
  });

  it("zählt die Kaution von vor einem Umzug nicht", () => {
    const alt = kaution({ mieterId: "a", mietverhaeltnisId: "v0", istAktuell: false });
    expect(mieterOhneKaution(wohnung(mieter("a", "2026-12-01", "v1")), [alt]).map((o) => o.mieterId)).toEqual(["a"]);
  });
});
