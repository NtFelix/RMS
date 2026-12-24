import { neutralizeCsvFormula } from '@/lib/csv-export';
import type { ExportZeile } from '@/lib/export/tabellen';

/**
 * Bereitet einen Wert für die CSV-Erzeugung im Worker vor. Der Worker schreibt Werte unverändert: Objekte würden zu
 * "[object Object]", und Texte wie "=HYPERLINK(...)" würde die Tabellenkalkulation als Formel ausführen.
 */
function csvWert(wert: unknown): string | number | boolean {
  if (wert === null || wert === undefined) return '';
  if (typeof wert === 'string') return neutralizeCsvFormula(wert);
  if (typeof wert === 'number' || typeof wert === 'boolean') return wert;
  return JSON.stringify(wert);
}

/** Zeilen für die CSV-Datei. Leere Tabellen liefern eine leere Zeile, damit die Datei ihre Kopfzeile behält. */
export function csvZeilen(zeilen: readonly ExportZeile[], spalten: readonly string[]): ExportZeile[] {
  const quelle = zeilen.length > 0 ? zeilen : [{} as ExportZeile];
  return quelle.map((zeile) => Object.fromEntries(spalten.map((spalte) => [spalte, csvWert(zeile[spalte])])));
}
