/**
 * Reads a number as it is typed in Germany: "1.234,56", "1.200", "72,5" and also "72.5". A dot followed by exactly three
 * digits separates thousands, otherwise "1.200" would silently become 1,2. Returns null for anything that is not a
 * non-negative number.
 */
export function parseZahl(eingabe: string): number | null {
  const text = eingabe.replace(/[\s€]/g, "");
  if (/^\d+(,\d+)?$/.test(text) || /^\d{1,3}(\.\d{3})+(,\d+)?$/.test(text)) {
    return Number(text.replace(/\./g, "").replace(",", "."));
  }
  return /^\d+\.\d+$/.test(text) ? Number(text) : null;
}

const EURO = new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" });
const DEZIMAL = new Intl.NumberFormat("de-DE", { maximumFractionDigits: 2 });

export const formatEuro = (betrag: number) => EURO.format(betrag);
export const formatZahl = (zahl: number) => DEZIMAL.format(zahl);
/** For an input field: without thousands separators, so the text stays easy to edit. */
export const zahlAlsEingabe = (zahl: number | null | undefined) => (zahl == null ? "" : String(zahl).replace(".", ","));
