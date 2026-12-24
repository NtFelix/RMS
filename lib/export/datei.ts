import { neutralizeCsvFormula } from '@/lib/csv-export';
import type { ExportErgebnis } from '@/lib/export/laden';
import type { ExportAnfrage } from '@/lib/export/optionen';
import type { ExportZeile } from '@/lib/export/tabellen';

/** Mehr Zeichen je Zelle lässt das Excel-Format nicht zu */
const EXCEL_MAX_ZEICHEN = 32767;

/** Die Daten passen nicht in das gewählte Format; die Meldung ist für den Nutzer bestimmt. */
export class ExportFormatFehler extends Error {}

type Zellwert = string | number | boolean;

/** Listen und Objekte haben in einer Zelle keine eigene Darstellung und würden sonst zu "[object Object]". */
function zellwert(wert: unknown): Zellwert {
  if (wert === null || wert === undefined) return '';
  if (typeof wert === 'string' || typeof wert === 'number' || typeof wert === 'boolean') return wert;
  return JSON.stringify(wert);
}

/**
 * CSV-Zeilen für den Worker. Er schreibt Werte unverändert, deshalb werden Texte wie "=HYPERLINK(...)" hier
 * entschärft. Leere Tabellen liefern eine leere Zeile, damit die Datei ihre Kopfzeile behält.
 */
function csvZeilen({ zeilen, spalten }: ExportErgebnis): ExportZeile[] {
  const quelle = zeilen.length > 0 ? zeilen : [{} as ExportZeile];
  return quelle.map((zeile) =>
    Object.fromEntries(
      spalten.map((spalte) => {
        const wert = zellwert(zeile[spalte]);
        return [spalte, typeof wert === 'string' ? neutralizeCsvFormula(wert) : wert];
      })
    )
  );
}

async function excelDatei(ergebnisse: readonly ExportErgebnis[]): Promise<ArrayBuffer> {
  const XLSX = await import('xlsx');
  const mappe = XLSX.utils.book_new();
  for (const { label, spalten, zeilen } of ergebnisse) {
    const zellen = zeilen.map((zeile) => spalten.map((spalte) => zellwert(zeile[spalte])));
    if (zellen.some((zeile) => zeile.some((wert) => typeof wert === 'string' && wert.length > EXCEL_MAX_ZEICHEN))) {
      throw new ExportFormatFehler(
        `„${label}“ enthält Texte, die für eine Excel-Zelle zu lang sind. Bitte wählen Sie CSV oder JSON.`
      );
    }
    // Texte werden als Textzellen geschrieben, Excel führt sie nicht als Formel aus.
    XLSX.utils.book_append_sheet(mappe, XLSX.utils.aoa_to_sheet([spalten, ...zellen]), label);
  }
  return XLSX.write(mappe, { type: 'array', bookType: 'xlsx', compression: true });
}

function dateiAntwort(inhalt: BodyInit, contentType: string, dateiname: string): Response {
  return new Response(inhalt, {
    headers: { 'Content-Type': contentType, 'Content-Disposition': `attachment; filename="${dateiname}"` },
  });
}

/** Erzeugt die Download-Antwort im gewählten Format. */
export async function exportDatei(
  ergebnisse: readonly ExportErgebnis[],
  { format, von, bis, zeitraumNach }: Pick<ExportAnfrage, 'format' | 'von' | 'bis' | 'zeitraumNach'>
): Promise<Response> {
  switch (format) {
    case 'csv': {
      const { generateZIP } = await import('@/lib/worker-client');
      return generateZIP(Object.fromEntries(ergebnisse.map((e) => [e.name, csvZeilen(e)])), 'datenexport.zip');
    }
    case 'xlsx':
      return dateiAntwort(
        await excelDatei(ergebnisse),
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'datenexport.xlsx'
      );
    case 'json':
      return dateiAntwort(
        JSON.stringify(
          {
            erstellt_am: new Date().toISOString(),
            zeitraum: { von: von ?? null, bis: bis ?? null, nach: zeitraumNach },
            daten: Object.fromEntries(ergebnisse.map((e) => [e.name, e.zeilen])),
          },
          null,
          2
        ),
        'application/json; charset=utf-8',
        'datenexport.json'
      );
  }
}
