// Zahlen in der Tabelle sind de-DE formatiert ("2.500,00"); parseFloat läse daraus 2.5. Nur reine Zahlen werden
// numerisch verglichen, alles andere (Namen, Orte) per localeCompare.
const GERMAN_NUMBER = /^-?(\d{1,3}(\.\d{3})+|\d+)(,\d+)?$/
const PLAIN_NUMBER = /^-?\d+(\.\d+)?$/
export function parseSortNumber(value: unknown): number {
  if (typeof value === "number") return value
  const str = String(value).trim()
  // "16.67" ist ein Dezimalpunkt, "2.500" ein Tausenderpunkt (de-DE)
  if (PLAIN_NUMBER.test(str) && !/^-?\d{1,3}(\.\d{3})+$/.test(str)) return Number(str)
  return GERMAN_NUMBER.test(str) ? Number(str.replace(/\./g, "").replace(",", ".")) : NaN
}
