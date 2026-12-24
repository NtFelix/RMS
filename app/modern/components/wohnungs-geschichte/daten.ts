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
  /** Zeile in figuren.png */
  figur: number
}

/** Letzter Wechsel in einer Wohnung, daraus entsteht die Szene im Zimmer */
export interface Umzug {
  /** Zählt je Wohnung hoch, damit jeder Wechsel die Szene neu startet */
  nr: number
  richtung: "ein" | "aus"
  figur: number
  /** Spalte in einrichtung.png. Fehlt beim Auszug der ersten Mieter, deren Möbel sind Teil des Zimmerbilds */
  einrichtung?: number
}

export interface Wohnung {
  name: string
  groesse: number
  miete: number
  /** Ohne Mieter steht die Wohnung leer */
  mieter?: Mieter
  umzug?: Umzug
}

export const HAEUSER: Haus[] = haeuser
/** Das erste Modellhaus ist das aufgeschnittene Haus: Seine Fenster stehen in derselben Reihenfolge wie WOHNUNGEN */
export const EIGENES_HAUS = 0

export const WOHNUNGEN: Wohnung[] = [
  { name: "3. OG links", groesse: 65, miete: 850, mieter: { name: "Familie Sommer", email: "sommer@example.org", figur: 0 } },
  { name: "3. OG rechts", groesse: 58, miete: 780, mieter: { name: "Karl Winter", email: "winter@example.org", figur: 1 } },
  { name: "2. OG links", groesse: 85, miete: 1100, mieter: { name: "Familie Yilmaz", email: "yilmaz@example.org", figur: 2 } },
  { name: "2. OG rechts", groesse: 72, miete: 920 },
  { name: "1. OG links", groesse: 61, miete: 790, mieter: { name: "Erik Brandt", email: "brandt@example.org", figur: 3 } },
  { name: "1. OG rechts", groesse: 78, miete: 1010, mieter: { name: "Paula Nowak", email: "nowak@example.org", figur: 4 } },
]

/** Wer einziehen kann. Einer mehr als Wohnungen, damit nach einem Auszug immer jemand anderes frei ist */
export const NEUE_MIETER: Mieter[] = [
  { name: "Lea Hofmann", email: "hofmann@example.org", figur: 5 },
  { name: "Jonas Keller", email: "keller@example.org", figur: 6 },
  { name: "Mira Vogel", email: "vogel@example.org", figur: 7 },
  { name: "Tom Berger", email: "berger@example.org", figur: 8 },
  { name: "Ines Roth", email: "roth@example.org", figur: 9 },
  { name: "Samir Haddad", email: "haddad@example.org", figur: 10 },
  { name: "Nele Arnold", email: "arnold@example.org", figur: 11 },
]
export const EINRICHTUNGEN = 3

/** Lässt den Mieter aus- oder einen zufälligen neuen einziehen, mit anderer Figur und anderen Möbeln als zuletzt */
export function wechsle(wohnungen: Wohnung[], nr: number, zufall: () => number = Math.random): Wohnung[] {
  const waehle = <T,>(liste: T[]) => liste[Math.floor(zufall() * liste.length)]
  const { mieter, umzug } = wohnungen[nr]
  const naechste = (umzug?.nr ?? 0) + 1
  const setze = (neu: Pick<Wohnung, "mieter" | "umzug">) => wohnungen.map((w, i) => (i === nr ? { ...w, ...neu } : w))

  if (mieter) return setze({ mieter: undefined, umzug: { nr: naechste, richtung: "aus", figur: mieter.figur, einrichtung: umzug?.einrichtung } })

  const neuer = waehle(NEUE_MIETER.filter((m) => m.figur !== umzug?.figur && !wohnungen.some((w) => w.mieter?.figur === m.figur)))
  const einrichtung = waehle([...Array(EINRICHTUNGEN).keys()].filter((art) => art !== umzug?.einrichtung))
  return setze({ mieter: neuer, umzug: { nr: naechste, richtung: "ein", figur: neuer.figur, einrichtung } })
}

const ANZAHL = ["", "einer Wohnung", "zwei Wohnungen", "drei Wohnungen", "vier Wohnungen", "fünf Wohnungen", "allen Wohnungen"]

export function leerstand(wohnungen: Wohnung[]) {
  const frei = wohnungen.filter((w) => !w.mieter)
  if (!frei.length) return "Jetzt brennt überall Licht, das Haus ist voll."
  if (frei.length === 1) return `Im ${frei[0].name} ist es dunkel, dort fehlt ein Mieter.`
  return `In ${ANZAHL[frei.length]} ist es dunkel, dort fehlen Mieter.`
}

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
