// Spaltenraster der Wohnungen-Tabelle. Gemeinsame Quelle für die Tabelle (<colgroup>, table-fixed) und das Skeleton der
// Seite: beide haben so dasselbe Raster. Der Inhalt bestimmt keine Breite mehr (vorher wuchs die Tabelle mit den
// längsten Namen und Häusern auf ~1155 px und scrollte bei jeder Viewport-Breite unter ~1440 px); Text wird mit Ellipsis
// gekürzt.
//  - feste Spalten (px): Checkbox, Größe, Miete, €/m², Status, Aktionen
//  - Wohnung und Haus: ohne Breite, teilen sich den Rest zu gleichen Teilen
// Maße (px, mit px-3-Zellrand) nach den gemessenen Inhalten: Kopfzellen mit Symbol, Beschriftung und Sortierpfeil
// (Größe ~106, Miete ~102, €/m² ~98, Status ~107), Werte "1.234,56 m²" (~103), "12.345,67 €" (~101), "12,34 €/m²" (~96),
// Badge "vermietet" (~101), drei Aktionsknöpfe (~102 + Rand rechts 8).
export const APARTMENT_TABLE_COLUMNS = {
  select: 44,
  groesse: 112,
  miete: 108,
  pricePerSqm: 104,
  status: 116,
  aktionen: 112,
} as const

/**
 * Mindestbreite der ganzen Tabelle (px): bei weniger Platz scrollt der Wrapper horizontal, statt die Spalten weiter
 * zu quetschen. Dann sind Wohnung und Haus je ~142 px breit; bei 1280 px Viewport hat die Seite 906 px Tabellenbreite
 * (je ~155 px, kein Scrollen). Vorher scrollte die Tabelle bis ~1440 px Viewport.
 */
export const APARTMENT_TABLE_MIN_WIDTH = 880

/** Spaltenraster als CSS-Grid (Skeleton): dieselben Breiten wie die <col>-Elemente der Tabelle, in Spaltenreihenfolge. */
export const APARTMENT_TABLE_GRID_TEMPLATE = [
  `${APARTMENT_TABLE_COLUMNS.select}px`, // Checkbox
  "minmax(0, 1fr)", // Wohnung
  `${APARTMENT_TABLE_COLUMNS.groesse}px`, // Größe
  `${APARTMENT_TABLE_COLUMNS.miete}px`, // Miete
  `${APARTMENT_TABLE_COLUMNS.pricePerSqm}px`, // €/m²
  "minmax(0, 1fr)", // Haus
  `${APARTMENT_TABLE_COLUMNS.status}px`, // Status
  `${APARTMENT_TABLE_COLUMNS.aktionen}px`, // Aktionen
].join(" ")
