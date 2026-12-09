export type CsvCellValue = string | number | null | undefined;

export interface DownloadCsvOptions {
  includeBom?: boolean;
}

/**
 * Escapes a single CSV value according to RFC 4180.
 * Returns an empty string for null or undefined, and wraps values containing
 * commas, double quotes, or line breaks (\n, \r) in double quotes with doubled
 * internal quotes.
 */
export function escapeCsvValue(value: CsvCellValue): string {
  if (value === null || value === undefined) {
    return '';
  }

  const stringValue = String(value);

  if (
    stringValue.includes(',') ||
    stringValue.includes('"') ||
    stringValue.includes('\n') ||
    stringValue.includes('\r')
  ) {
    return `"${stringValue.replace(/"/g, '""')}"`;
  }

  return stringValue;
}

/**
 * Serializes header labels and data rows into an RFC 4180 CSV string,
 * escaping both headers and every cell value.
 */
export function buildCsvContent(
  headers: readonly string[],
  rows: readonly (readonly CsvCellValue[])[]
): string {
  const csvHeader = headers.map((header) => escapeCsvValue(header)).join(',');
  const csvRows = rows.map((row) => row.map((cell) => escapeCsvValue(cell)).join(','));
  return [csvHeader, ...csvRows].join('\n');
}

/**
 * Triggers a browser download of CSV content as a UTF-8 file (with BOM by
 * default for Excel compatibility) and cleans up the temporary anchor and
 * object URL.
 */
export function downloadCsv(
  csvContent: string,
  filename: string,
  options?: DownloadCsvOptions
): void {
  const { includeBom = true } = options ?? {};
  const content = includeBom ? `\uFEFF${csvContent}` : csvContent;
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;

  document.body.appendChild(link);
  try {
    link.click();
  } finally {
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
