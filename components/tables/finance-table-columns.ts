// Spaltenraster der Transaktionen-Tabelle. Gemeinsame Quelle für die Tabelle (<colgroup>, table-fixed) und das Skeleton
// der Seite: beide haben so dasselbe Raster. Der Inhalt bestimmt keine Breite mehr (vorher wuchs die Tabelle mit den
// längsten Bezeichnungen und sprang beim Nachladen weiterer Zeilen); Text wird mit Ellipsis gekürzt.
//  - feste Spalten (px): Checkbox, Datum, Betrag, Typ, Aktionen
//  - Wohnung: Anteil der Tabellenbreite (wächst mit der Seite, kürzt aber früher als die Bezeichnung)
//  - Bezeichnung: ohne Breite, bekommt den Rest (Avatar, Name, Büroklammer)
// Maße (px, mit px-3-Zellrand) aus den Inhalten abgeleitet, nicht am laufenden System gemessen: Kopfzellen mit Symbol,
// Beschriftung und Sortierpfeil (Datum ~110, Betrag ~114, Typ ~98), Werte "31.12.2025" (~100), "-12.345,67 €" (~110),
// Badge "Einnahme" (~100), drei Aktionsknöpfe (~102 + Rand rechts 8).
export const FINANCE_TABLE_COLUMNS = {
  select: 44,
  datum: 112,
  betrag: 120,
  typ: 112,
  aktionen: 112,
} as const

/** Anteil der Tabellenbreite für die Wohnung-Spalte. */
export const FINANCE_TABLE_WOHNUNG_SHARE = 16

/**
 * Mindestbreite der ganzen Tabelle (px): bei weniger Platz scrollt der Wrapper horizontal, statt die Spalten weiter
 * zu quetschen. Bei dieser Breite sind Wohnung ~144 px und Bezeichnung ~256 px breit (Text neben dem Avatar ~184 px);
 * bei 1280 px Viewport hat die Seite 906 px Tabellenbreite (kein Scrollen).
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
