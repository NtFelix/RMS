/** Zeitstempel als deutsches Datum, z. B. „29. Januar 2027“. */
export function formatDatum(zeitstempel: string): string {
  return new Date(zeitstempel).toLocaleDateString("de-DE", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Berlin" })
}
