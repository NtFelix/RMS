// Spaltenraster der Transaktionen-Tabelle. Gemeinsame Quelle für die Tabelle (<colgroup>, table-fixed) und das Skeleton
// der Seite: beide haben so dasselbe Raster. Der Inhalt bestimmt keine Breite mehr (vorher wuchs die Tabelle mit den
// längsten Bezeichnungen und sprang beim Nachladen weiterer Zeilen); Text wird mit Ellipsis gekürzt.
//  - feste Spalten (px): Checkbox, Datum, Betrag, Typ, Aktionen
//  - Wohnung: Anteil der Tabellenbreite (wächst mit der Seite, kürzt aber früher als die Bezeichnung)
//  - Bezeichnung: ohne Breite, bekommt den Rest (Avatar, Name, Büroklammer)
// Maße (px, mit px-3-Zellrand) nach den gemessenen Inhalten (Prod-Build bei 1280 px, Seed-Daten): Kopfzellen mit Symbol,
// Beschriftung und Sortierpfeil (Datum ~96, Betrag ~97, Typ ~77), Werte "05.12.2026" (~77), "1.250.000,00 €" (~99, der
// breiteste Betrag), Badge "Einnahme" (~74), drei Aktionsknöpfe (~102 + Rand rechts 8).
export const FINANCE_TABLE_COLUMNS = {
  select: 44,
  datum: 108,
  betrag: 124,
  typ: 104,
  aktionen: 112,
} as const

/** Anteil der Tabellenbreite für die Wohnung-Spalte. */
export const FINANCE_TABLE_WOHNUNG_SHARE = 16

/**
 * Mindestbreite der ganzen Tabelle (px): bei weniger Platz scrollt der Wrapper horizontal, statt die Spalten weiter
 * zu quetschen. Bei dieser Breite sind Wohnung ~144 px und Bezeichnung ~264 px breit (Text neben dem Avatar ~192 px);
 * bei 1280 px Viewport hat die Seite 906 px Tabellenbreite (kein Scrollen), dort sind es ~145 und ~269 px.
 */
export const FINANCE_TABLE_MIN_WIDTH = 900

/** Spaltenraster als CSS-Grid (Skeleton): dieselben Breiten wie die <col>-Elemente der Tabelle, in Spaltenreihenfolge. */
export const FINANCE_TABLE_GRID_TEMPLATE = [
  `${FINANCE_TABLE_COLUMNS.select}px`, // Checkbox
  "minmax(0, 1fr)", // Bezeichnung
  `${FINANCE_TABLE_WOHNUNG_SHARE}%`, // Wohnung
  `${FINANCE_TABLE_COLUMNS.datum}px`, // Datum
  `${FINANCE_TABLE_COLUMNS.betrag}px`, // Betrag
  `${FINANCE_TABLE_COLUMNS.typ}px`, // Typ
  `${FINANCE_TABLE_COLUMNS.aktionen}px`, // Aktionen
].join(" ")
