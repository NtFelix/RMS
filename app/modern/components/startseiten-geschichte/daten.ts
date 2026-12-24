import { INFO_EMAIL, ROUTES } from "@/lib/constants"
import type { Stelle } from "../pixel-geschichte/stil"

/** Beispieldaten der Startseite. Beträge in Euro. */
export const euro = (betrag: number) => `${betrag.toLocaleString("de-DE")}\u00a0€`

interface Haus {
  name: string
  /** Name des Hauses im Bild, für Screenreader */
  ort: string
  titel: string
  text: string
  link: string
  ziel: string
  zeilen: readonly (readonly [string, string, string])[]
  /** Mitte des Hauses in Kunstpixeln, dorthin fährt die Straße auf dem Handy */
  x: number
  stelle: Stelle
}

export const HAEUSER: readonly Haus[] = [
  {
    name: "Wohnungen",
    ort: "Mietshaus",
    titel: "Im Mietshaus: wer wohnt wo?",
    text: "Jede Wohnung zeigt Mieter, Einzug, Größe und Miete. Steht eine leer, sehen Sie das sofort.",
    link: "Zur Wohnungsverwaltung",
    ziel: ROUTES.FEATURES_WOHNUNGSVERWALTUNG,
    zeilen: [["Wohnung 1", "vermietet", euro(720)], ["Wohnung 2", "vermietet", euro(680)], ["Wohnung 3", "leer", euro(0)]],
    x: 83,
    stelle: [14, 60, 138, 162],
  },
  {
    name: "Übersicht",
    ort: "Wohnhaus",
    titel: "Am Küchentisch: wie steht es heute?",
    text: "Belegung, Einnahmen und Ausgaben stehen zusammen auf einer Seite. Das reicht für den ersten Kaffee.",
    link: "Selbst ausprobieren",
    ziel: ROUTES.LOGIN,
    zeilen: [["Belegung", "", "11 von 12"], ["Einnahmen im Juni", "", euro(8140)], ["Ausgaben im Juni", "", euro(2365)]],
    x: 248,
    stelle: [182, 94, 134, 128],
  },
  {
    name: "Finanzen",
    ort: "Bank",
    titel: "In der Bank: was kam rein, was ging raus?",
    text: "Mieten und Rechnungen stehen je Wohnung beieinander. Buchungen exportieren Sie als CSV.",
    link: "Zur Finanzverwaltung",
    ziel: ROUTES.FEATURES_FINANZVERWALTUNG,
    zeilen: [["Miete Wohnung 1", "Einnahme", euro(720)], ["Klempner", "Ausgabe", euro(240)], ["Hauswart", "Ausgabe", euro(310)]],
    x: 399,
    stelle: [342, 110, 114, 112],
  },
  {
    name: "Betriebskosten",
    ort: "Fabrik",
    titel: "In der Fabrik: wer zahlt welchen Anteil?",
    text: "Kosten sammeln, Zählerstände dazu, Schlüssel wählen. Am Ende kommt für jeden Mieter ein PDF heraus.",
    link: "Zur Betriebskostenabrechnung",
    ziel: ROUTES.FEATURES_BETRIEBSKOSTEN,
    zeilen: [["Heizung", "nach Rechnung", euro(4860)], ["Hauswart", "pro Fläche", euro(3720)], ["Müll", "pro Mieter", euro(1680)]],
    x: 556,
    stelle: [488, 96, 136, 126],
  },
]

export const EINZUG = [["Einzug", "15.06.2026"], ["Größe", "68\u00a0m²"], ["Kaltmiete", euro(695)], ["Wasserzähler", "184\u00a0m³"]] as const

export const MIETEN = [["Wohnung 1", 720], ["Wohnung 2", 680], ["Wohnung 4", 810], ["Wohnung 5", 740]] as const
export const MIETEN_SOLL = MIETEN.reduce((summe, [, betrag]) => summe + betrag, 0)

export const AUFGABEN = [
  ["Rauchmelder prüfen", "12. Juni"],
  ["Angebot für die Dachrinne einholen", "16. Juni"],
  ["Wasserzähler ablesen", "30. Juni"],
  ["Fahrradkeller aufräumen", "ohne Termin"],
] as const

export const ABRECHNUNG = [["Kosten gesammelt", euro(10260)], ["Zählerstände", "12 von 12"], ["Mieterwechsel", "1"], ["Fertige PDFs", "7"]] as const

export const GROESSEN = [
  { bild: "klein", name: "Privatvermieter", text: "Ein Haus, ein paar Wohnungen, kein Büro. Sie fangen ohne Schulung an." },
  { bild: "mittel", name: "Kleine Hausverwaltungen", text: "Mehrere Häuser, mehrere Leute im Team. Rollen regeln, wer was sieht." },
  {
    bild: "gross",
    name: "Mehr als 25 Wohnungen",
    text: "Dafür gibt es noch keinen Tarif. Schreiben Sie uns, wie viele es sind und was Sie brauchen.",
    link: "E-Mail schreiben",
    ziel: `mailto:${INFO_EMAIL}`,
  },
] as const

export const SICHER = [
  ["Datenbank in Frankfurt", "Ihre Daten sind in Deutschland gespeichert und werden verschlüsselt übertragen."],
  ["Jeden Tag gesichert", "Die Sicherung läuft von selbst. Sie müssen an nichts denken."],
  ["Jederzeit mitnehmen", "Ihren ganzen Datenbestand laden Sie als ZIP mit CSV-Dateien herunter."],
] as const
