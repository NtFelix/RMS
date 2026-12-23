import haeuser from "./haeuser.json"

/** Modellhaus auf dem Tisch. Jedes Fenster ist eine Wohnung, `leer` nennt die ohne Mieter. Maße sind Kunstpixel im Bild. */
export interface Haus {
  name: string
  ort: string
  breite: number
  hoehe: number
  /** Linke Kante, gemessen ab der Tischmitte */
  links: number
  /** Linke obere Ecke der Scheiben, gezeichnet in scripts/generate-wohnungs-geschichte.mjs */
  fenster: number[][]
  leer: number[]
}

export interface Mieter {
  name: string
  email: string
}

export interface Wohnung {
  name: string
  groesse: number
  miete: number
  /** Ohne Mieter steht die Wohnung leer */
  mieter?: Mieter
}

export const HAEUSER: Haus[] = haeuser
/** Das erste Modellhaus ist das aufgeschnittene Haus: Seine Fenster stehen in derselben Reihenfolge wie WOHNUNGEN */
export const EIGENES_HAUS = 0

export const WOHNUNGEN: Wohnung[] = [
  { name: "3. OG links", groesse: 65, miete: 850, mieter: { name: "Familie Sommer", email: "sommer@example.org" } },
  { name: "3. OG rechts", groesse: 58, miete: 780, mieter: { name: "Karl Winter", email: "winter@example.org" } },
  { name: "2. OG links", groesse: 85, miete: 1100, mieter: { name: "Familie Yilmaz", email: "yilmaz@example.org" } },
  { name: "2. OG rechts", groesse: 72, miete: 920 },
  { name: "1. OG links", groesse: 61, miete: 790, mieter: { name: "Erik Brandt", email: "brandt@example.org" } },
  { name: "1. OG rechts", groesse: 78, miete: 1010, mieter: { name: "Paula Nowak", email: "nowak@example.org" } },
]

/** Zieht ein, wenn man auf der Seite einen Mieter einträgt */
export const NEUER_MIETER: Mieter = { name: "Lea Hofmann", email: "hofmann@example.org" }

export const ZAEHLER = [
  { name: "Kaltwasser", stand: "00412", nachkomma: "6", einheit: "m³" },
  { name: "Warmwasser", stand: "00187", nachkomma: "3", einheit: "m³" },
  { name: "Strom", stand: "08214", nachkomma: "0", einheit: "kWh" },
  { name: "Gas", stand: "02930", nachkomma: "4", einheit: "m³" },
  { name: "Wärme", stand: "14076", nachkomma: "0", einheit: "kWh" },
]

const GANZ = new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR", maximumFractionDigits: 0 })
const GENAU = new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" })

export const euro = (betrag: number) => GANZ.format(betrag)
export const quadratmeterpreis = ({ miete, groesse }: Wohnung) => `${GENAU.format(miete / groesse)}/m²`

export function belegung({ fenster, leer }: Haus) {
  const vermietet = fenster.length - leer.length
  return { wohnungen: fenster.length, vermietet, quote: `${Math.round((vermietet / fenster.length) * 100)}\u00a0%` }
}
