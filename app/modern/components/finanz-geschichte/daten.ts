import buchungen from "./buchungen.json"
import szene from "./szene.json"

export interface Buchung {
  tag: number
  name: string
  wohnung: string
  /** Einnahmen positiv, Ausgaben negativ. */
  betrag: number
  /** Nur bei selbst abgehakten Mieten: Monat (0 bis 11), in dem sie bezahlt wurden */
  bezahltIm?: number
}

/** Was der Besucher im Hausflur selbst umgestellt hat. Alles andere gilt wie in buchungen.json. */
export type Mietstand = Record<string, "offen" | { tag: number; monat: number }>
export const mietSchluessel = (monat: number, wohnung: string) => `${monat}/${wohnung}`

export type Ansicht = "einnahmen" | "ausgaben" | "rest"

const JAHR = 2026
export const WOHNUNGEN = ["Erdgeschoss links", "Erdgeschoss rechts", "1. OG links", "1. OG rechts", "2. OG"]

const summe = (liste: Buchung[]) => liste.reduce((s, b) => s + b.betrag, 0)

// Die Häuser und Keller im Bild sind nach denselben Buchungen gezeichnet (scripts/generate-finanz-geschichte.mjs).
export const MONATE = (buchungen as { monat: string; kurz: string; notiz: string; buchungen: Buchung[] }[]).map((m, i) => {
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

/** Rechnet den Mietstand in alle Monate ein. Häuser und Schilder im Bild bleiben, wie sie gezeichnet sind. */
export function mitMietstand(stand: Mietstand): Monat[] {
  return MONATE.map((m, i) => {
    const heute: Buchung[] = []
    const sonst: Buchung[] = []
    for (const b of m.buchungen) {
      const neu = b.betrag > 0 ? stand[mietSchluessel(i, b.wohnung)] : undefined
      if (!neu) sonst.push(b)
      else if (neu !== "offen") heute.push({ ...b, tag: neu.tag, bezahltIm: neu.monat })
    }
    if (sonst.length === m.buchungen.length) return m
    const buchungen = [...heute, ...sonst]
    const einnahmen = summe(buchungen.filter((b) => b.betrag > 0))
    return { ...m, buchungen, einnahmen, rest: einnahmen - m.ausgaben }
  })
}

/** Stand nach dem gewählten Monat. Hochgerechnet wird wie in der App: Durchschnitt mal zwölf. */
export function jahresstand(monate: Monat[], bis: number) {
  const bisher = monate.slice(0, bis + 1).reduce((s, m) => s + m.rest, 0)
  const durchschnitt = bisher / (bis + 1)
  return { bisher, durchschnitt, prognose: durchschnitt * 12 }
}

const EURO = new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR", maximumFractionDigits: 0 })
export const euro = (betrag: number) => EURO.format(betrag).replace("-", "−")
export const euroMitVorzeichen = (betrag: number) => `${betrag < 0 ? "−" : "+"} ${euro(Math.abs(betrag))}`

const zweistellig = (n: number) => String(n).padStart(2, "0")
export const datum = (tag: number, monat: number) => `${zweistellig(tag)}.${zweistellig(monat + 1)}.`
export const datumMitJahr = (tag: number, monat: number) => `${datum(tag, monat)}${JAHR}`
