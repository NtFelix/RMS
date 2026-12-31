import type { Stelle } from "../pixel-geschichte/stil"

export const API_ADRESSE = "https://api.mietevo.de"

interface Wagen {
  name: string
  pfad: string
  inhalt: string
  /** Felder der Beispielantwort als fertige JSON-Zeilen */
  felder: readonly [string, string][]
  /** Feld, das die Beispielanfrage ändert */
  aenderung: readonly [string, string]
}

/** Die sieben Endpunkte in der Reihenfolge der Wagen im Bild */
export const WAGEN: readonly Wagen[] = [
  { name: "Häuser", pfad: "haeuser", inhalt: "Name, Anschrift und Größe", felder: [["name", '"Ahornweg 4"'], ["ort", '"Musterstadt"'], ["groesse", "412"]], aenderung: ["groesse", "418"] },
  { name: "Wohnungen", pfad: "wohnungen", inhalt: "Größe, Miete und das Haus dazu", felder: [["name", '"Wohnung 3"'], ["groesse", "68"], ["miete", "695"]], aenderung: ["miete", "710"] },
  { name: "Mieter", pfad: "mieter", inhalt: "Name, Kontakt, Einzug und Auszug", felder: [["nachname", '"Muster"'], ["einzug", '"2026-06-15"'], ["auszug", "null"]], aenderung: ["auszug", '"2027-03-31"'] },
  { name: "Finanzen", pfad: "finanzen", inhalt: "Einnahmen und Ausgaben mit Datum", felder: [["name", '"Klempner"'], ["betrag", "240"], ["ist_einnahmen", "false"]], aenderung: ["betrag", "255"] },
  { name: "Aufgaben", pfad: "aufgaben", inhalt: "Was ansteht, bis wann, ob erledigt", felder: [["name", '"Rauchmelder prüfen"'], ["faelligkeitsdatum", '"2026-06-12"'], ["ist_erledigt", "false"]], aenderung: ["ist_erledigt", "true"] },
  { name: "Zähler", pfad: "zaehler", inhalt: "Typ, Einheit und Wohnung", felder: [["zaehler_typ", '"Kaltwasser"'], ["einheit", '"m³"'], ["ist_aktiv", "true"]], aenderung: ["ist_aktiv", "false"] },
  { name: "Ablesungen", pfad: "zaehler-ablesungen", inhalt: "Zähler, Datum, Stand und Verbrauch", felder: [["zaehler_id", '"9c41…"'], ["ablese_datum", '"2025-12-31"'], ["verbrauch", "41"]], aenderung: ["verbrauch", "42"] },
]

/** Ein Wagen ist 75 Kunstpixel lang, siehe scripts/generate-api-geschichte.mjs */
export const wagenStelle = (nr: number): Stelle => [9 + 75 * nr, 160, 70, 58]
export const wagenMitte = (nr: number) => 44 + 75 * nr

export const AKTIONEN = ["Abrufen", "Anlegen", "Ändern", "Löschen"] as const

const json = (felder: readonly (readonly [string, string])[], einzug = "") =>
  `{\n${felder.map(([name, wert]) => `${einzug}  "${name}": ${wert}`).join(",\n")}\n${einzug}}`

const ID = ["id", '"3f2a…"'] as const

export function anfrage({ pfad, felder, aenderung }: Wagen, aktion: number) {
  const adresse = `${API_ADRESSE}/${pfad}`
  const kopf = "\nAuthorization: Bearer mie_live_…"
  return [
    `GET ${adresse}?page=1&limit=20${kopf}`,
    `POST ${adresse}${kopf}\n\n${json(felder)}`,
    `PATCH ${adresse}/3f2a…${kopf}\n\n${json([aenderung])}`,
    `DELETE ${adresse}/3f2a…${kopf}`,
  ][aktion]
}

/** Antwort der API, null nach dem Löschen */
export function antwort({ felder, aenderung }: Wagen, aktion: number) {
  if (aktion === 3) return null
  if (aktion === 0) return `{\n  "data": [${json([ID, ...felder], "  ")}],\n  "meta": { "page": 1, "limit": 20, "total": 1 }\n}`
  const neu = aktion === 2 ? felder.map((feld) => (feld[0] === aenderung[0] ? aenderung : feld)) : felder
  return `{\n  "data": ${json([ID, ...neu], "  ")}\n}`
}

export const SIGNALE = [
  { bild: "beantragt", titel: "Beantragen", text: "Jemand aus dem Team braucht einen Schlüssel und wählt die Rechte dafür." },
  { bild: "genehmigt", titel: "Genehmigen", text: "Eine berechtigte Person prüft die Rechte und gibt ihn frei." },
  { bild: "aktiv", titel: "Losfahren", text: "Der Schlüssel erscheint genau einmal. Legen Sie ihn in einen Passwortspeicher." },
  { bild: "pausiert", titel: "Anhalten", text: "Pausieren oder widerrufen geht jederzeit, ein Ablaufdatum auch." },
] as const

/** Module, für die ein Schlüssel Rechte bekommt. Die API prüft Zähler und Ablesungen gemeinsam. */
export const MODULE = ["Häuser", "Wohnungen", "Mieter", "Finanzen", "Aufgaben", "Zähler und Ablesungen"] as const
export const RECHTE = ["Lesen", "Anlegen", "Ändern", "Löschen"] as const

/**
 * Schaltet ein Recht eines Moduls um. Wie in der App (setAction in components/settings/api-keys/permissions.ts) gibt es
 * kein Schreiben ohne Lesen: Schreibrechte setzen das Leserecht mit, ohne Leserecht entfallen auch sie.
 */
export function umgeschaltet(zeile: readonly boolean[], recht: number): boolean[] {
  const an = !zeile[recht]
  return zeile.map((bisher, i) => {
    if (i === recht) return an
    if (recht === 0) return bisher && an
    return bisher || (an && i === 0)
  })
}

const rechte = (gesetzt: Partial<Record<(typeof MODULE)[number], number>>) => MODULE.map((modul) => RECHTE.map((_, i) => i < (gesetzt[modul] ?? 0)))

export const VORLAGEN = [
  { name: "Nur lesen", rechte: MODULE.map(() => [true, false, false, false]), satz: "Gut für Auswertungen: Das Programm sieht alles, ändert aber nichts." },
  { name: "Ablesedienst", rechte: rechte({ "Zähler und Ablesungen": 2 }), satz: "Der Ablesedienst trägt Zählerstände ein. Mieter und Finanzen sieht er nicht." },
  { name: "Buchhaltung", rechte: rechte({ Wohnungen: 1, Finanzen: 3 }), satz: "Die Buchhaltung liest und schreibt Buchungen und kennt dazu die Wohnungen." },
]
