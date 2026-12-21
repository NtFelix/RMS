// Spaltenraster der Mieter-Tabelle. Gemeinsame Quelle für die Tabelle (<colgroup>, table-fixed) und das Skeleton der
// Seite: beide haben so dasselbe Raster, und es ist in allen Ansichten (Mieter, Bewerber, mit/ohne Kaution-Button)
// gleich. Der Inhalt bestimmt keine Breite mehr (lange Texte werden mit Ellipsis gekürzt).
//  - feste Spalten (px): Checkbox, Telefon, Nebenkosten/Score, Aktionen
//  - Name: Anteil der Tabellenbreite (wächst mit der Seite)
//  - E-Mail und Wohnung: ohne Breite, teilen sich den Rest zu gleichen Teilen
export const TENANT_TABLE_COLUMNS = {
  select: 44,
  telefon: 136,
  nebenkosten: 128,
  aktionen: 128,
} as const

/** Anteil der Tabellenbreite für die Name-Spalte. */
export const TENANT_TABLE_NAME_SHARE = 22

/**
 * Mindestbreite der ganzen Tabelle (px): bei weniger Platz scrollt der Wrapper horizontal, statt die Spalten weiter
 * zu quetschen. Bei dieser Breite sind Name ~198 px und E-Mail/Wohnung je ~135 px breit; bei 1280 px Viewport hat
 * die Seite 906 px Tabellenbreite (kein Scrollen).
 */
export const TENANT_TABLE_MIN_WIDTH = 900

/** Spaltenraster als CSS-Grid (Skeleton): dieselben Breiten wie die <col>-Elemente der Tabelle, in Spaltenreihenfolge. */
export const TENANT_TABLE_GRID_TEMPLATE = [
  `${TENANT_TABLE_COLUMNS.select}px`, // Checkbox
  `${TENANT_TABLE_NAME_SHARE}%`, // Name
  "minmax(0, 1fr)", // E-Mail
  `${TENANT_TABLE_COLUMNS.telefon}px`, // Telefon
  "minmax(0, 1fr)", // Wohnung
  `${TENANT_TABLE_COLUMNS.nebenkosten}px`, // Nebenkosten / Score
  `${TENANT_TABLE_COLUMNS.aktionen}px`, // Aktionen
].join(" ")
