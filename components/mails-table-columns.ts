// Spaltenraster der E-Mail-Tabelle. Gemeinsame Quelle für die Tabelle (<colgroup>, table-fixed) und das Skeleton der
// Seite: beide haben so dasselbe Raster. Der Inhalt bestimmt keine Breite mehr (vorher wuchs die Tabelle mit dem
// längsten Absender/Betreff auf ~1100 px und scrollte bei 1280 px Viewport); Text wird mit Ellipsis gekürzt.
//  - feste Spalten (px): Checkbox, Status, Datum, Quelle, Aktionen
//  - Absender: Anteil der Tabellenbreite (wächst mit der Seite)
//  - Betreff: ohne Breite, bekommt den Rest
// Maße (px, mit px-3-Zellrand) nach den gemessenen Inhalten: Status-Symbol 28 (+24), Datum "02.01.2026 10:00" ~117 (+24),
// breitestes Quellen-Badge ~69 (+24), Kopfzelle "Quelle" mit Symbol ~75 (+24), vier Aktionsknöpfe 134 (+8 Rand rechts).
export const MAILS_TABLE_COLUMNS = {
  select: 44,
  status: 56,
  datum: 144,
  quelle: 104,
  aktionen: 144,
} as const

/** Anteil der Tabellenbreite für die Absender-Spalte (Prozent). */
export const MAILS_TABLE_SENDER_SHARE = 20

/**
 * Mindestbreite der ganzen Tabelle (px): bei weniger Platz scrollt der Wrapper horizontal, statt die Spalten weiter
 * zu quetschen. Dann sind Absender ~180 px und Betreff ~228 px breit; bei 1280 px Viewport hat die Seite 906 px
 * Tabellenbreite (Absender ~181, Betreff ~233, kein Scrollen).
 */
export const MAILS_TABLE_MIN_WIDTH = 900

/** Spaltenraster als CSS-Grid (Skeleton): dieselben Breiten wie die <col>-Elemente der Tabelle, in Spaltenreihenfolge. */
export const MAILS_TABLE_GRID_TEMPLATE = [
  `${MAILS_TABLE_COLUMNS.select}px`, // Checkbox
  `${MAILS_TABLE_COLUMNS.status}px`, // Status
  `${MAILS_TABLE_SENDER_SHARE}%`, // Absender
  "minmax(0, 1fr)", // Betreff
  `${MAILS_TABLE_COLUMNS.datum}px`, // Datum
  `${MAILS_TABLE_COLUMNS.quelle}px`, // Quelle
  `${MAILS_TABLE_COLUMNS.aktionen}px`, // Aktionen
].join(" ")
