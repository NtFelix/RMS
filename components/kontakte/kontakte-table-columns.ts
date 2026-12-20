import type { CSSProperties } from "react"

// Spaltenraster der Kontakte-Tabelle. Gemeinsame Quelle für die Tabelle (<colgroup>, table-fixed) und das Skeleton der
// Seite: beide haben so dasselbe Raster, unabhängig von den Daten und davon, ob die Aktionen-Spalte (Rechte) da ist.
// Der Inhalt bestimmt keine Breite mehr (lange Namen, E-Mail-Adressen und Orte werden mit Ellipsis gekürzt).
//  - feste Spalten (px): Anrede, Telefon, Rollen, Aktionen
//  - Name und Ort: Anteil der Tabellenbreite (wachsen mit der Seite)
//  - E-Mail: ohne Breite, bekommt den Rest (wächst am stärksten: E-Mail-Adressen sind die längsten Werte)
// Maße (px, inklusive px-3-Zellrand = 24), an den natürlichen Inhaltsbreiten gemessen (statisches Layout, System-Schrift statt Inter, Beispieldaten): Anrede
// "Keine Angabe" 89 + 24 = 113 (Kopf mit Symbol 91; Spalte 116), Telefon "+49 170 1234567" ~124 + 24 = 148, Rollen beide Badges
// "Mieter" + "Bewerber" 143 + 24 = 167, Aktionen Kopf mit Symbol 92 (-6 Randausgleich) + Rand 12/8 = 106 (zwei Knöpfe
// à 32 px sind schmaler).
//
// Anrede-Spalte: nur ab dem Breakpoint 2xl (1536 px Viewport, Seite 1162 px). Darunter fehlt der Platz: bei 1280 px
// Viewport hat die Seite 906 px, Telefon + Rollen + Aktionen brauchen davon 424 und lassen sich nicht kürzen; mit Anrede
// (116) blieben für die E-Mail-Spalte 130 px (106 px Text, jede Adresse abgeschnitten), ohne sie 228 px. Die Anrede steht
// weiterhin in der Hover-Karte und im Bearbeiten-Dialog.
export const KONTAKT_TABLE_COLUMNS = {
  anrede: 116,
  telefon: 148,
  rollen: 168,
  aktionen: 108,
} as const

/** Anteil der Tabellenbreite für die Spalten Name und Ort. */
export const KONTAKT_TABLE_NAME_SHARE = 16
export const KONTAKT_TABLE_ORT_SHARE = 12

/**
 * Mindestbreite der ganzen Tabelle (px): bei weniger Platz scrollt der Wrapper horizontal, statt die Spalten weiter
 * zu quetschen. Bei 1280 px Viewport hat die Seite 906 px Tabellenbreite (kein Scrollen).
 */
export const KONTAKT_TABLE_MIN_WIDTH = 900

// Klassen der Anrede-Spalte (ausgeschrieben, damit Tailwind sie findet): ausgeblendet unter 2xl. Das <col> muss
// mit ausgeblendet werden, sonst reserviert table-fixed den Platz weiter.
export const KONTAKT_ANREDE_COL_CLASS = "hidden 2xl:table-column"
export const KONTAKT_ANREDE_CELL_CLASS = "hidden 2xl:table-cell"
export const KONTAKT_ANREDE_SKELETON_CLASS = "hidden 2xl:block"

/**
 * Spaltenraster als CSS-Grid (Skeleton): dieselben Breiten wie die <col>-Elemente der Tabelle, in Spaltenreihenfolge.
 * Ohne Rechte zum Bearbeiten und Löschen entfällt die Aktionen-Spalte (mitAktionen = false), wie in der Tabelle.
 * Ohne Anrede-Spalte (mitAnrede = false) das Raster unterhalb von 2xl.
 */
export function kontaktTableGridTemplate(mitAktionen = true, mitAnrede = true): string {
  return [
    `${KONTAKT_TABLE_NAME_SHARE}%`, // Name
    ...(mitAnrede ? [`${KONTAKT_TABLE_COLUMNS.anrede}px`] : []), // Anrede
    "minmax(0, 1fr)", // E-Mail
    `${KONTAKT_TABLE_COLUMNS.telefon}px`, // Telefon
    `${KONTAKT_TABLE_ORT_SHARE}%`, // Ort
    `${KONTAKT_TABLE_COLUMNS.rollen}px`, // Rollen
    ...(mitAktionen ? [`${KONTAKT_TABLE_COLUMNS.aktionen}px`] : []), // Aktionen
  ].join(" ")
}

// Das Raster des Skeletons hängt vom Breakpoint ab, ein Inline-Style kennt keine Media Query: beide Raster stehen als
// CSS-Variablen im Style, die Klasse wählt ab 2xl das Raster mit der Anrede-Spalte.
export const KONTAKT_TABLE_GRID_CLASS =
  "[grid-template-columns:var(--kontakt-grid)] 2xl:[grid-template-columns:var(--kontakt-grid-2xl)]"

export function kontaktTableGridStyle(mitAktionen = true): CSSProperties {
  return {
    "--kontakt-grid": kontaktTableGridTemplate(mitAktionen, false),
    "--kontakt-grid-2xl": kontaktTableGridTemplate(mitAktionen, true),
  } as CSSProperties
}
