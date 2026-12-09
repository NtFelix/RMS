// Raster der Widgets auf dem Dashboard. View und Skeleton teilen sich die Klassen, damit beim Laden nichts springt.
// Feste Zeilenhöhe: die Widgets füllen ihre Zelle (h-full) und scrollen bei Bedarf intern.

export const WIDGET_GRID_CLASS = "grid grid-cols-1 auto-rows-[320px] gap-4 p-4 sm:p-6 lg:grid-cols-2"

// Mietzahlungen: ab lg zwei Zeilen hoch, damit die Liste neben Belegung und Einnahmen/Ausgaben Platz hat
export const WIDGET_TALL_CLASS = "min-h-0 overflow-hidden lg:row-span-2"

export const WIDGET_CLASS = "min-h-0 overflow-hidden"

// Reihenfolge = Platzierung im Raster (Auto-Placement)
export const WIDGET_IDS = ["belegung", "mietzahlungen", "einnahmen-ausgaben", "transaktionen", "nebenkosten"] as const
