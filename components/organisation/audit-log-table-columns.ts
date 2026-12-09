// Spaltenraster der Audit-Log-Tabelle. Gemeinsame Quelle für die Tabelle (<colgroup>, table-fixed) und den
// Platzhalter des Tabs (Skeleton): beide haben so dasselbe Raster. Der Inhalt bestimmt keine Breite (lange Namen und
// Datenbereiche werden mit Ellipsis gekürzt, die Hover-Karte zeigt den vollen Text).
//  - feste Spalten (px): Checkbox, Zeitpunkt, Datenbereich, Aktion, Aktionen
//  - Geändert von: ohne Breite, bekommt den Rest (wächst mit der Seite)
export const AUDIT_LOG_TABLE_COLUMNS = {
  select: 44,
  zeitpunkt: 164,
  datenbereich: 200,
  aktion: 124,
  aktionen: 80,
} as const

/** Mindestbreite der Spalte "Geändert von" (px): Name und, ab lg, die E-Mail-Adresse in Klammern. */
export const AUDIT_LOG_TABLE_USER_MIN = 220

/**
 * Mindestbreite der ganzen Tabelle (px): bei weniger Platz scrollt der Wrapper horizontal, statt die Spalten weiter
 * zu quetschen.
 */
export const AUDIT_LOG_TABLE_MIN_WIDTH =
  Object.values(AUDIT_LOG_TABLE_COLUMNS).reduce((sum, width) => sum + width, 0) + AUDIT_LOG_TABLE_USER_MIN

/** Spaltenraster als CSS-Grid (Skeleton): dieselben Breiten wie die <col>-Elemente der Tabelle, in Spaltenreihenfolge. */
export const AUDIT_LOG_TABLE_GRID_TEMPLATE = [
  `${AUDIT_LOG_TABLE_COLUMNS.select}px`, // Checkbox
  `${AUDIT_LOG_TABLE_COLUMNS.zeitpunkt}px`, // Zeitpunkt
  `${AUDIT_LOG_TABLE_COLUMNS.datenbereich}px`, // Datenbereich
  `${AUDIT_LOG_TABLE_COLUMNS.aktion}px`, // Aktion
  `minmax(${AUDIT_LOG_TABLE_USER_MIN}px, 1fr)`, // Geändert von
  `${AUDIT_LOG_TABLE_COLUMNS.aktionen}px`, // Aktionen
].join(" ")
