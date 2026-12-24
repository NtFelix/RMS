import { etageAusName, planeGebaeude, sortiereFuerGebaeude, wohnungenProEtage } from "./bauplan";
import { zeichneGebaeude, zeichneSchublade } from "./zeichnung";

const wohnungen = (anzahl: number) => Array.from({ length: anzahl }, (_, i) => ({ id: `w${i}`, belegt: i % 2 === 0 }));

describe("planeGebaeude", () => {
  it.each([
    [0, "baustelle"],
    [1, "einfamilienhaus"],
    [2, "doppelhaus"],
    [3, "mehrfamilienhaus"],
    [40, "mehrfamilienhaus"],
  ])("zeichnet %i Wohnungen als %s", (anzahl, typ) => {
    expect(planeGebaeude("haus", wohnungen(anzahl)).typ).toBe(typ);
  });

  it.each([1, 2, 3, 4, 5, 7, 9, 14, 31, 80])("gibt jeder von %i Wohnungen einen eigenen Platz", (anzahl) => {
    const { einheiten, bloecke, hoehe } = planeGebaeude("haus", wohnungen(anzahl));
    expect(einheiten.map((e) => e.id)).toEqual(wohnungen(anzahl).map((w) => w.id));
    expect(new Set(einheiten.map((e) => `${e.x0}/${e.z0}`)).size).toBe(anzahl);
    // Jede Wohnung liegt ganz in einem Baukörper
    for (const e of einheiten) {
      expect(bloecke.some((b) => e.x0 >= b.x0 && e.x1 <= b.x1 && e.z0 >= b.z0 && e.z1 <= b.z1)).toBe(true);
      expect(e.z1).toBeLessThanOrEqual(hoehe);
    }
  });

  it("legt 2 bis 3 Wohnungen auf eine Etage und wird erst bei sehr vielen breiter", () => {
    expect([3, 4, 5, 9, 30].map(wohnungenProEtage)).toEqual([2, 2, 3, 3, 3]);
    expect(wohnungenProEtage(80)).toBe(8);
    expect(planeGebaeude("haus", wohnungen(9)).einheiten.at(-1)?.etage).toBe(2);
  });

  it("setzt eine nicht volle oberste Etage als Staffelgeschoss auf", () => {
    expect(planeGebaeude("haus", wohnungen(6)).bloecke).toHaveLength(1);
    const { bloecke } = planeGebaeude("haus", wohnungen(7));
    expect(bloecke).toHaveLength(2);
    expect(bloecke[1].x1).toBeLessThan(bloecke[0].x1);
  });

  it("gibt demselben Haus immer dasselbe Aussehen, unabhängig von der Belegung", () => {
    const leer = planeGebaeude("haus-1", wohnungen(5).map((w) => ({ ...w, belegt: false })));
    const voll = planeGebaeude("haus-1", wohnungen(5));
    expect(leer.ton).toBe(voll.ton);
    expect(leer.bloecke).toEqual(voll.bloecke);
  });
});

describe("sortiereFuerGebaeude", () => {
  it("ordnet nach der Etage im Namen, danach nach dem Namen", () => {
    const namen = ["Dachgeschoss", "2. OG links", "Wohnung 10", "EG rechts", "Wohnung 2", "1. OG", "Souterrain", "EG links"];
    expect(sortiereFuerGebaeude(namen.map((name) => ({ name }))).map((w) => w.name)).toEqual([
      "Souterrain",
      "EG links",
      "EG rechts",
      "1. OG",
      "2. OG links",
      "Wohnung 2",
      "Wohnung 10",
      "Dachgeschoss",
    ]);
  });

  it("erkennt eine Etage nur als eigenes Wort", () => {
    expect(etageAusName("Steg 4")).toBe(500);
    expect(etageAusName("3.OG")).toBe(3);
  });
});

describe("Zeichnung", () => {
  it.each([0, 1, 2, 3, 7, 12])("enthält bei %i Wohnungen nur gültige Koordinaten", (anzahl) => {
    const plan = planeGebaeude("haus", wohnungen(anzahl));
    const bild = zeichneGebaeude(plan, "voll");
    const schubladen = plan.einheiten.map((e) => zeichneSchublade(plan, e, 70));
    expect(JSON.stringify([bild, schubladen])).not.toMatch(/NaN|Infinity|null,null/);
    expect(bild.einheiten).toHaveLength(anzahl);
  });

  it("macht in vermieteten Wohnungen Licht, in freien nicht", () => {
    const bild = zeichneGebaeude(planeGebaeude("haus", wohnungen(4)), "voll");
    for (const { einheit, tafel } of bild.einheiten) {
      expect(tafel.some((f) => f.t === "licht-l")).toBe(einheit.belegt);
      expect(tafel.some((f) => f.t === "glas-l")).toBe(!einheit.belegt);
    }
  });
});
