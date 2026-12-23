// Spaltenraster der Betriebskosten-Tabelle. Gemeinsame Quelle für die Tabelle (<colgroup>, table-fixed) und das
// Skeleton der Seite: beide haben so dasselbe Raster. Der Inhalt bestimmt keine Breite mehr (vorher wuchs die Tabelle
// mit den längsten Zellen auf ~1335 px und scrollte bei jeder Viewport-Breite unter 1920 px); Text wird mit Ellipsis
// gekürzt.
//  - feste Spalten (px): Checkbox, Zeitraum, Kostenarten, Beträge, Berechnungsarten, Zählerkosten, Aktionen
//  - Haus: ohne Breite, bekommt den Rest (wächst mit der Seite)
// Maße (px, mit px-3-Zellrand) nach den gemessenen Inhalten: Zeitraum "1.1.2025 bis 31.12.2025" + Badge "360 Tage"
// (~236), Badge "7 Kostenarten" (~103), "4.420,00 €" + "7 Positionen" (~150), Badge "7 Berechnungsarten" (~140),
// Kopfzelle "Zählerkosten" mit Symbol und Sortierpfeil, drei Aktionsknöpfe (~102).
export const OPERATING_COSTS_TABLE_COLUMNS = {
  select: 44,
  zeitraum: 260,
  kostenarten: 128,
  betraege: 176,
  berechnungsarten: 164,
  zaehlerkosten: 128,
  aktionen: 112,
} as const

/** Mindestbreite der Haus-Spalte (px): sie bekommt den Rest, aber nie weniger ("Wohnanlage Prenzlauer Berg" ~190 px + Zellrand). */
export const OPERATING_COSTS_TABLE_HAUS_MIN = 216

/**
 * Mindestbreite der ganzen Tabelle (px): bei weniger Platz scrollt der Wrapper horizontal, statt die Spalten weiter
 * zu quetschen. Bei 1440 px Viewport hat die Seite 1066 px Tabellenbreite (162 px Scroll), ab ~1600 px scrollt nichts mehr
 * (vorher ~1335 px Inhaltsbreite, Scroll bis 1920 px).
 */
export const OPERATING_COSTS_TABLE_MIN_WIDTH =
  Object.values(OPERATING_COSTS_TABLE_COLUMNS).reduce((sum, width) => sum + width, 0) + OPERATING_COSTS_TABLE_HAUS_MIN

/** Spaltenraster als CSS-Grid (Skeleton): dieselben Breiten wie die <col>-Elemente der Tabelle, in Spaltenreihenfolge. */
export const OPERATING_COSTS_TABLE_GRID_TEMPLATE = [
  `${OPERATING_COSTS_TABLE_COLUMNS.select}px`, // Checkbox
  `${OPERATING_COSTS_TABLE_COLUMNS.zeitraum}px`, // Zeitraum
  "minmax(0, 1fr)", // Haus
  `${OPERATING_COSTS_TABLE_COLUMNS.kostenarten}px`, // Kostenarten
  `${OPERATING_COSTS_TABLE_COLUMNS.betraege}px`, // Beträge
  `${OPERATING_COSTS_TABLE_COLUMNS.berechnungsarten}px`, // Berechnungsarten
  `${OPERATING_COSTS_TABLE_COLUMNS.zaehlerkosten}px`, // Zählerkosten
  `${OPERATING_COSTS_TABLE_COLUMNS.aktionen}px`, // Aktionen
].join(" ")
