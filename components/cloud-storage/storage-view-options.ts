import type { SortDirection } from "@/components/dashboard/shell"

// Ansichts-, Sortier- und Filteroptionen des Dateibrowsers: von der Top-Bar (Filter-/Sortiermenü), der Secondary Rail
// (Kategorien mit Zählern) und der Auswertung in CloudStorage gemeinsam genutzt.

export type ViewMode = "grid" | "list"
export type SortKey = "name" | "date" | "size" | "type"
export type FilterType = "all" | "folders" | "images" | "documents" | "recent"
export type CategoryFilter = Exclude<FilterType, "all">

export const SORT_OPTIONS: { value: SortKey; label: string }[] = [
  { value: "name", label: "Name" },
  { value: "date", label: "Datum" },
  { value: "size", label: "Größe" },
  { value: "type", label: "Dateityp" },
]

/** Richtung, die beim Wechsel der Sortierung gilt: Datum und Größe zuerst das Neueste bzw. Größte (wie bisher). */
export const DEFAULT_SORT_DIRECTION: Record<SortKey, SortDirection> = {
  name: "asc",
  date: "desc",
  size: "desc",
  type: "asc",
}

export const CATEGORY_OPTIONS: { value: CategoryFilter; label: string }[] = [
  { value: "folders", label: "Ordner" },
  { value: "images", label: "Bilder" },
  { value: "documents", label: "Dokumente" },
  { value: "recent", label: "Kürzlich" },
]

const IMAGE_EXTENSIONS: ReadonlySet<string> = new Set(["jpg", "jpeg", "png", "gif", "webp", "svg"])
const DOCUMENT_EXTENSIONS: ReadonlySet<string> = new Set(["pdf", "doc", "docx", "txt", "rtf", "odt"])

const RECENT_DAYS = 7
const DAY_MS = 24 * 60 * 60 * 1000

export function fileExtension(name: string): string {
  const dot = name.lastIndexOf(".")
  return dot === -1 ? "" : name.slice(dot + 1).toLowerCase()
}

export function isImageFile(name: string): boolean {
  return IMAGE_EXTENSIONS.has(fileExtension(name))
}

export function isDocumentFile(name: string): boolean {
  return DOCUMENT_EXTENSIONS.has(fileExtension(name))
}

/** Startzeitpunkt des Zeitraums "Kürzlich" (letzte 7 Tage) in ms. */
export function recentCutoff(now: number = Date.now()): number {
  return now - RECENT_DAYS * DAY_MS
}

export function fileMatchesFilter(file: { name: string; updated_at: string }, filter: FilterType, cutoff: number): boolean {
  switch (filter) {
    case "folders":
      return false
    case "images":
      return isImageFile(file.name)
    case "documents":
      return isDocumentFile(file.name)
    case "recent":
      return new Date(file.updated_at).getTime() > cutoff
    default:
      return true
  }
}

/** Ordner bleiben bei "Alle", "Ordner" und "Kürzlich" sichtbar. */
export function folderMatchesFilter(filter: FilterType): boolean {
  return filter === "all" || filter === "folders" || filter === "recent"
}

type Sortable = { name: string; updated_at?: string; size?: number }

/** Vergleich zweier Einträge nach Schlüssel und Richtung; bei Gleichstand nach Name. */
export function compareItems(a: Sortable, b: Sortable, key: SortKey, direction: SortDirection): number {
  let result = 0
  switch (key) {
    case "date":
      result = new Date(a.updated_at || 0).getTime() - new Date(b.updated_at || 0).getTime()
      break
    case "size":
      result = (a.size || 0) - (b.size || 0)
      break
    case "type":
      result = fileExtension(a.name).localeCompare(fileExtension(b.name))
      break
    default:
      result = a.name.localeCompare(b.name)
  }
  if (result !== 0) return direction === "asc" ? result : -result
  return a.name.localeCompare(b.name)
}
