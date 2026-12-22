import buchungen from "./buchungen.json"
import szene from "./szene.json"

export interface Buchung {
  tag: number
  name: string
  wohnung: string
  /** Einnahmen positiv, Ausgaben negativ. */
  betrag: number
}

export type Ansicht = "einnahmen" | "ausgaben" | "rest"

const JAHR = 2026
export const WOHNUNGEN = ["Erdgeschoss links", "Erdgeschoss rechts", "1. OG links", "1. OG rechts", "2. OG"]

const summe = (liste: Buchung[]) => liste.reduce((s, b) => s + b.betrag, 0)

// Die Häuser und Keller im Bild sind nach denselben Buchungen gezeichnet (scripts/generate-finanz-geschichte.mjs).
export const MONATE = buchungen.map((m, i) => {
  const einnahmen = summe(m.buchungen.filter((b) => b.betrag > 0))
  const ausgaben = -summe(m.buchungen.filter((b) => b.betrag < 0))
  const mitte = szene.ersterMonat + i * szene.abstand
  // Jedes vierte Haus hat einen Schornstein, dort sitzt das Schild höher
  const schildAbstand = i % 4 === 2 ? 22 : 10
  return {
    ...m,
    titel: `${m.monat} ${JAHR}`,
    einnahmen,
    ausgaben,
    rest: einnahmen - ausgaben,
    /** Größte Rechnung des Monats; der Hausmeister kommt jeden Monat und wäre kein interessanter Beleg. */
    rechnung: m.buchungen.filter((b) => b.betrag < 0 && b.name !== "Hausmeister").sort((a, b) => a.betrag - b.betrag)[0],
    /** Kunstpixel im Bild der Straße */
    bild: {
      links: mitte - szene.abstand / 2,
      schildOben: szene.grund - einnahmen * szene.skala - schildAbstand,
      schildUnten: szene.grund + ausgaben * szene.skala + 12,
      rohr: mitte + szene.rohrVersatz,
      rohrOben: szene.grund + 3 + Math.round(ausgaben * szene.skala),
    },
  }
})

export type Monat = (typeof MONATE)[number]

/** Stand nach dem gewählten Monat. Hochgerechnet wird wie in der App: Durchschnitt mal zwölf. */
export function jahresstand(bis: number) {
  const bisher = MONATE.slice(0, bis + 1).reduce((s, m) => s + m.rest, 0)
  const durchschnitt = bisher / (bis + 1)
  return { bisher, durchschnitt, prognose: durchschnitt * 12 }
}

export function gefiltert(monat: Monat, ansicht: Ansicht) {
  if (ansicht === "rest") return monat.buchungen
  return monat.buchungen.filter((b) => (ansicht === "einnahmen" ? b.betrag > 0 : b.betrag < 0))
}

const EURO = new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR", maximumFractionDigits: 0 })
export const euro = (betrag: number) => EURO.format(betrag)
export const euroMitVorzeichen = (betrag: number) => `${betrag < 0 ? "−" : "+"} ${euro(Math.abs(betrag))}`

const zweistellig = (n: number) => String(n).padStart(2, "0")
export const datum = (tag: number, monat: number) => `${zweistellig(tag)}.${zweistellig(monat + 1)}.`
export const datumMitJahr = (tag: number, monat: number) => `${datum(tag, monat)}${JAHR}`
