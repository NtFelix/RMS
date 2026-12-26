// Raster der Widgets auf dem Dashboard. View und Skeleton teilen sich die Klassen, damit beim Laden nichts springt.
// Feste Zeilenhöhe: die Widgets füllen ihre Zelle (h-full) und scrollen bei Bedarf intern.

export const WIDGET_GRID_CLASS = "grid grid-cols-1 auto-rows-[320px] gap-4 p-4 sm:p-6 lg:grid-cols-2 max-md:auto-rows-auto max-md:gap-3 max-md:p-3 max-md:sm:p-3"

// Handy: Höhe je Widget statt Rasterzeile, Diagramme und Listen brauchen mehr als 320px
// Mietzahlungen: ab lg zwei Zeilen hoch, damit die Liste neben Belegung und Einnahmen/Ausgaben Platz hat
export const WIDGET_TALL_CLASS = "min-h-0 overflow-hidden lg:row-span-2 max-md:h-[480px]"

export const WIDGET_CLASS = "min-h-0 overflow-hidden max-md:h-[360px]"

// Reihenfolge = Platzierung im Raster (Auto-Placement)
export const WIDGET_IDS = ["belegung", "mietzahlungen", "einnahmen-ausgaben", "transaktionen", "nebenkosten"] as const
