import { MIETEVO_MCP_URL } from "@/lib/constants"
import type { Stelle } from "../pixel-geschichte/bausteine"

export const MCP_ADRESSE = `${MIETEVO_MCP_URL}/mcp`

/** Stufen einer Freigabe, wie sie die Zustimmungsseite (app/oauth/consent) anbietet */
export const STUFEN = ["Kein Zugriff", "Nur lesen", "Lesen und schreiben"] as const

/** Bereiche mit Werkzeugen im MCP-Server. `stufen` zählt die Stufen, die dort etwas bewirken: Für Zähler gibt es kein Werkzeug zum Schreiben. */
export const BEREICHE = [
  { name: "Immobilien", text: "Häuser und Wohnungen", stufen: 3 },
  { name: "Mieter", text: "Mieterdaten mit Einzug und Auszug", stufen: 3 },
  { name: "Finanzen", text: "Buchungen und Betriebskosten", stufen: 3 },
  { name: "Zähler", text: "Zähler mit letzter Ablesung", stufen: 2 },
] as const

/** Fenster im Bild und der Bereich, zu dem sie gehören. Dieselben Maße stehen in scripts/generate-mcp-geschichte.mjs. */
export const FENSTER: readonly { name: string; bereich: number; stelle: Stelle }[] = [
  { name: "Häuser", bereich: 0, stelle: [216, 66, 60, 40] },
  { name: "Wohnungen", bereich: 0, stelle: [290, 66, 60, 40] },
  { name: "Mieter", bereich: 1, stelle: [364, 66, 60, 40] },
  { name: "Buchungen", bereich: 2, stelle: [216, 122, 60, 40] },
  { name: "Betriebskosten", bereich: 2, stelle: [290, 122, 60, 40] },
  { name: "Zähler", bereich: 3, stelle: [364, 122, 60, 40] },
]

/** Beispielfragen: Welcher Bereich muss mindestens auf welcher Stufe stehen, und welches Werkzeug antwortet? */
export const FRAGEN = [
  { frage: "Welche Wohnungen hat das Haus am Ahornweg?", bereich: 0, stufe: 1, werkzeug: "read_apartment", antwort: "Sechs Wohnungen, zusammen 412 m². Die größte ist Wohnung 5 mit 84 m²." },
  { frage: "Wann wurde der Wasserzähler in Wohnung 2 abgelesen?", bereich: 3, stufe: 1, werkzeug: "get_meters", antwort: "Zuletzt am 31.12.2025. Der Stand war 184 m³." },
  { frage: "Was steht 2025 für die Heizung in der Abrechnung?", bereich: 2, stufe: 1, werkzeug: "get_betriebskosten", antwort: "4.860 €, verteilt nach Rechnung." },
  { frage: "Trag 240 € für den Klempner in Wohnung 3 ein.", bereich: 2, stufe: 2, werkzeug: "write_transaction", antwort: "Eingetragen: Ausgabe über 240 € für Wohnung 3." },
  {
    frage: "Lösch die Buchung vom Klempner wieder.",
    bereich: 2,
    stufe: 2,
    werkzeug: "write_transaction",
    antwort: "Das wäre die Ausgabe über 240 € für Wohnung 3. Soll ich sie wirklich löschen?",
    fragtNach: true,
  },
] as const

export const TUEREN = [
  { bild: "zu", text: "Der Bereich bleibt zu. Fragt der Assistent trotzdem, lehnt Mietevo ab." },
  { bild: "spalt", text: "Er kann nachsehen und zusammenfassen, aber nichts verändern." },
  { bild: "auf", text: "Er darf anlegen und ändern. Löschen nimmt Mietevo nur mit ausdrücklicher Bestätigung an." },
] as const

export const SCHRITTE = [
  ["Adresse kopieren", "Sie ist für alle gleich. Einen Schlüssel brauchen Sie nicht."],
  ["Im Assistenten einfügen", "In Claude, ChatGPT oder Cursor als neuen MCP-Server anlegen."],
  ["Anmelden und freigeben", "Mietevo fragt, welche Organisation und welche Bereiche es sein sollen."],
] as const
