import { berechneAuswertung, mieteProQm } from "./objekte-auswertung";
import type { BestandWohnung } from "./server/objekte-bestand";

const ALLE_RECHTE = { haeuserAnsehen: true, wohnungenAnsehen: true };
const HAEUSER = [
  { id: "h1", name: "Haus Eins", ort: "Musterstadt" },
  { id: "h2", name: "Haus Zwei", ort: null },
];
const wohnung = (id: string, rest: Partial<BestandWohnung> = {}): BestandWohnung => ({
  id, name: `Wohnung ${id}`, hausId: "h1", groesse: 50, miete: 500, belegt: true, ...rest,
});

describe("berechneAuswertung", () => {
  it("rechnet den Leerstand mit der Miete der leeren Wohnung, nicht mit dem Durchschnitt des Hauses", () => {
    const { gesamt, haeuser } = berechneAuswertung(HAEUSER, [wohnung("a", { miete: 1000 }), wohnung("b", { miete: 200, belegt: false })], ALLE_RECHTE);
    expect(gesamt).toMatchObject({ wohnungen: 2, belegt: 1, soll: 1200, leerstand: 200 });
    expect(haeuser![0]).toMatchObject({ id: "h1", soll: 1200, leerstand: 200, belegt: 1, wohnungen: 2 });
    // Haus ohne Wohnungen: keine erfundene Miete pro m²
    expect(haeuser![1]).toMatchObject({ id: "h2", wohnungen: 0, soll: 0, proQm: null });
  });

  it("nimmt für die Miete pro m² nur Wohnungen mit Größe", () => {
    expect(mieteProQm([{ groesse: 50, miete: 500 }, { groesse: 0, miete: 900 }])).toBe(10);
    expect(mieteProQm([{ groesse: 0, miete: 900 }])).toBeNull();
  });

  it("führt Wohnungen ohne (geladenes) Haus in eigener Zeile, damit die Tabelle die Summe ergibt", () => {
    const { gesamt, haeuser } = berechneAuswertung(HAEUSER, [wohnung("a"), wohnung("b", { hausId: null }), wohnung("c", { hausId: "weg" })], ALLE_RECHTE);
    expect(haeuser!.map((h) => [h.id, h.wohnungen])).toEqual([["h1", 1], ["h2", 0], [null, 2]]);
    expect(haeuser!.reduce((s, h) => s + h.soll, 0)).toBe(gesamt.soll);
  });

  it("zählt jede Wohnung in genau einer Größenklasse, Grenzwerte in der oberen", () => {
    const { wohnungen } = berechneAuswertung(HAEUSER, [44.9, 45, 74.9, 75, 100, 0].map((groesse, i) => wohnung(`${i}`, { groesse })), ALLE_RECHTE);
    expect(wohnungen!.groessen.map((g) => g.anzahl)).toEqual([1, 2, 1, 1]);
    expect(wohnungen!.ohneGroesse).toBe(1);
  });

  it("nennt die fünf teuersten leeren Wohnungen", () => {
    const leer = [100, 700, 300, 600, 200, 500].map((miete) => wohnung(`${miete}`, { miete, belegt: false }));
    const { wohnungen } = berechneAuswertung(HAEUSER, [...leer, wohnung("voll", { miete: 9000 })], ALLE_RECHTE);
    expect(wohnungen!.leerstand.map((w) => w.miete)).toEqual([700, 600, 500, 300, 200]);
    expect(wohnungen!.leerstand[0].hausName).toBe("Haus Eins");
  });

  it("gibt ohne wohnungen:ansehen keine einzelne Wohnung heraus", () => {
    const ergebnis = berechneAuswertung(HAEUSER, [wohnung("geheim", { belegt: false })], { haeuserAnsehen: true, wohnungenAnsehen: false });
    expect(ergebnis.wohnungen).toBeNull();
    expect(ergebnis.haeuser![0].soll).toBe(500);
    expect(JSON.stringify(ergebnis)).not.toContain("geheim");
  });

  it("gibt ohne haeuser:ansehen keine Zahlen je Haus heraus", () => {
    const ergebnis = berechneAuswertung(HAEUSER, [wohnung("a")], { haeuserAnsehen: false, wohnungenAnsehen: true });
    expect(ergebnis.haeuser).toBeNull();
    expect(ergebnis.wohnungen).not.toBeNull();
  });
});
