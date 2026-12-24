/** Beispielhaus mit sechs Wohnungen, sein Abrechnungsjahr und die Stationen der Fabrik. Alle Beträge in Euro. */

export type Schluessel = "Fläche" | "Mieter" | "Wohnung" | "nach Rechnung"

export interface Wohnung {
  name: string
  flaeche: number
  mieter: number
  /** Beträge, die laut Rechnung genau diese Wohnung betreffen */
  heizung: number
  muell: number
  vorauszahlung: number
}

export const WOHNUNGEN: Wohnung[] = [
  { name: "EG links", flaeche: 58, mieter: 2, heizung: 520, muell: 250, vorauszahlung: 160 },
  { name: "EG rechts", flaeche: 64, mieter: 1, heizung: 560, muell: 190, vorauszahlung: 150 },
  { name: "1. OG links", flaeche: 72, mieter: 3, heizung: 640, muell: 360, vorauszahlung: 180 },
  { name: "1. OG rechts", flaeche: 64, mieter: 2, heizung: 610, muell: 270, vorauszahlung: 155 },
  { name: "2. OG links", flaeche: 72, mieter: 3, heizung: 700, muell: 410, vorauszahlung: 175 },
  { name: "2. OG rechts", flaeche: 70, mieter: 1, heizung: 570, muell: 200, vorauszahlung: 170 },
]

const summe = (werte: number[]) => werte.reduce((bisher, wert) => bisher + wert, 0)

/** Müllrechnung, die sich an den Schlüsseln ausprobieren lässt */
export const MUELL = 1680
const NACH_FLAECHE = { hauswart: 2160, strom: 1920, grundsteuer: 1440, versicherungen: 1200 }

/** Kosten des Hauses im Jahr, Heizung und Müll eingeschlossen */
export const KOSTEN = MUELL + summe(Object.values(NACH_FLAECHE)) + summe(WOHNUNGEN.map((w) => w.heizung))

/** Anteil einer Wohnung an einem Betrag. Was nach Rechnung geht, steht bei der Wohnung und wird nicht gerechnet. */
export function anteil(betrag: number, schluessel: Exclude<Schluessel, "nach Rechnung">, wohnung: Wohnung) {
  if (schluessel === "Wohnung") return betrag / WOHNUNGEN.length
  const mass = schluessel === "Fläche" ? "flaeche" : "mieter"
  return (betrag * wohnung[mass]) / summe(WOHNUNGEN.map((w) => w[mass]))
}

/** Betriebskosten einer Wohnung im Jahr: Heizung nach Rechnung, Müll pro Wohnung, alles andere pro Fläche. */
export const jahreskosten = (wohnung: Wohnung) =>
  wohnung.heizung + anteil(MUELL, "Wohnung", wohnung) + anteil(summe(Object.values(NACH_FLAECHE)), "Fläche", wohnung)

export const euro = (betrag: number, cent = 0) =>
  new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR", minimumFractionDigits: cent, maximumFractionDigits: cent, useGrouping: true }).format(betrag)

export const prozent = (anteil: number, stellen = 0) => {
  const wert = Math.abs(anteil * 100).toLocaleString("de-DE", { minimumFractionDigits: stellen, maximumFractionDigits: stellen })
  return `${anteil < 0 ? "−" : "+"}${wert}\u00a0%`
}

/** Ergebnis der Abrechnung, wie es unter der Kostenaufstellung steht */
export function ergebnis(wohnung: Wohnung) {
  const offen = jahreskosten(wohnung) - wohnung.vorauszahlung * 12
  return `${offen > 0 ? "Nachzahlung" : "Guthaben"} ${euro(Math.abs(offen), 2)}`
}

/* ---------- Schlüssel ---------- */

interface Umlage {
  schluessel: Schluessel
  regel: string
  betrag: (wohnung: Wohnung) => number
  grund: (wohnung: Wohnung) => string
}

export const UMLAGEN: Umlage[] = [
  { schluessel: "Fläche", regel: "Wer mehr Quadratmeter hat, trägt mehr.", betrag: (w) => anteil(MUELL, "Fläche", w), grund: (w) => `${w.flaeche} m²` },
  { schluessel: "Mieter", regel: "Es zählt, wie viele Mieter in der Wohnung wohnen.", betrag: (w) => anteil(MUELL, "Mieter", w), grund: (w) => `${w.mieter} Mieter` },
  { schluessel: "Wohnung", regel: "Jede Wohnung zahlt denselben Teil.", betrag: (w) => anteil(MUELL, "Wohnung", w), grund: () => "1 von 6" },
  { schluessel: "nach Rechnung", regel: "Sie tragen je Mieter den Betrag ein, der auf der Rechnung steht.", betrag: (w) => w.muell, grund: () => "laut Rechnung" },
]

/* ---------- Wasserzähler ---------- */

/** Ab dieser Abweichung zur letzten Ablesung warnt Mietevo beim Eintragen, siehe components/meters/ablesungen-modal.tsx */
export const WARNSCHWELLE = 0.5

/** Wohnung mit dem Zahlendreher, als Stelle in WOHNUNGEN */
export const VERTIPPT = 4
export const STAND = { letzter: 1041, vertippt: 1192, richtig: 1129 }

/** Verbrauch in m³ je Wohnung: [letzte Ablesung, neue Ablesung] */
const VERBRAUCH = [[88, 91], [61, 58], [112, 118], [84, 80], [96, 0], [54, 57]]

export const zaehler = (korrigiert: boolean) =>
  VERBRAUCH.map(([letzter, gelesen], i) => {
    const neuer = i === VERTIPPT ? (korrigiert ? STAND.richtig : STAND.vertippt) - STAND.letzter : gelesen
    const abweichung = neuer / letzter - 1
    return { wohnung: WOHNUNGEN[i].name, letzter, neuer, abweichung, auffaellig: Math.abs(abweichung) > WARNSCHWELLE }
  })

/* ---------- Häuser im Vergleich ---------- */

export const JAHRE = [2023, 2024, 2025]
export const HAEUSER = [
  { name: "Lindenweg 4", kosten: [10980, 11460, KOSTEN] },
  { name: "Am Anger 12", kosten: [7340, 7610, 7480] },
  { name: "Mühlgasse 7", kosten: [15200, 15890, 16720] },
]

/* ---------- Stationen ---------- */

export interface Station {
  /** Mitte der Maschine im Bild, Kunstpixel. Dieselben Zahlen stehen in scripts/generate-betriebskosten-geschichte.mjs. */
  x: number
  name: string
  titel: string
  text: string
  zeilen: { name: string; zusatz: string; wert: string }[]
}

const abrechnung = (nr: number) => ({ name: WOHNUNGEN[nr].name, zusatz: `${WOHNUNGEN[nr].flaeche} m²`, wert: euro(jahreskosten(WOHNUNGEN[nr]), 2) })
const ablesung = (nr: number) => {
  const { wohnung, neuer, abweichung, auffaellig } = zaehler(false)[nr]
  return { name: wohnung, zusatz: auffaellig ? `${prozent(abweichung)} zur letzten Ablesung` : "unauffällig", wert: `${neuer} m³` }
}

export const STATIONEN: Station[] = [
  {
    x: 92,
    name: "Erfassen",
    titel: "Rechnungen kommen in den Trichter",
    text: "Sie tragen Kostenart, Betrag und Schlüssel ein. Die üblichen Kostenarten stehen schon bereit.",
    zeilen: [
      { name: "Hauswart und Reinigung", zusatz: "pro Fläche", wert: euro(NACH_FLAECHE.hauswart) },
      { name: "Müll und Entsorgung", zusatz: "pro Wohnung", wert: euro(MUELL) },
      { name: "Grundsteuer", zusatz: "pro Fläche", wert: euro(NACH_FLAECHE.grundsteuer) },
    ],
  },
  {
    x: 177,
    name: "Prüfen",
    titel: "Zählerstände laufen durch die Kontrolle",
    text: "Tragen Sie einen Stand ein, vergleicht Mietevo den Verbrauch mit der letzten Ablesung. Er fließt in die Abrechnung ein. Ganze Listen lesen Sie als CSV oder Excel ein.",
    zeilen: [VERTIPPT, 2, 1].map(ablesung),
  },
  {
    x: 316,
    name: "Verteilen",
    titel: "Der Schlüssel teilt auf",
    text: "Fläche, Mieter, Wohnung oder nach Rechnung: Jede Kostenart bekommt ihren Schlüssel. Bei Fläche und Wohnung bleibt der Anteil leerer Wohnungen bei Ihnen.",
    zeilen: [0, 2, 4].map(abrechnung),
  },
  {
    x: 441,
    name: "Drucken",
    titel: "Hinten kommen Abrechnungen heraus",
    text: "Für jeden Mieter ein PDF mit Kostenarten, Schlüsseln und Vorauszahlungen. Einzeln oder alle zusammen als ZIP.",
    zeilen: [
      // Abgerechnet wird je Mieter: Hier stehen die beiden Wohnungen, in denen nur einer wohnt
      ...[1, 5].map((nr) => ({ name: `Abrechnung ${WOHNUNGEN[nr].name}`, zusatz: ergebnis(WOHNUNGEN[nr]), wert: "PDF" })),
      { name: "Alle Mieter des Hauses", zusatz: "ein Download", wert: "ZIP" },
    ],
  },
]
