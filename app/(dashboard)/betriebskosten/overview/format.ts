import { APP_TIME_ZONE } from "@/utils/date-calculations";

export const CURRENCY_FORMATTER = new Intl.NumberFormat('de-DE', {
  style: 'currency',
  currency: 'EUR',
  maximumFractionDigits: 0
});

export const DECIMAL_FORMATTER = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Farben je Haus im Kostenanteil-Donut und im Entwicklungs-Diagramm */
export const HOUSE_CHART_COLORS = [
  "hsl(var(--primary, 221.2 83.2% 53.3%))",
  "hsl(var(--success, 142.1 76.2% 36.3%))",
  "hsl(var(--destructive, 0 84.2% 60.2%))",
  "hsl(200, 80%, 50%)",
  "hsl(280, 80%, 50%)",
  "hsl(40, 80%, 50%)"
];

const CALENDAR_DATE_FORMATTER = new Intl.DateTimeFormat('de-DE', { timeZone: APP_TIME_ZONE });

/**
 * Kalendertag als "31.12.2026", unabhängig von der Zeitzone des Geräts: Die lokalen Datums-Teile werden auf 12 Uhr UTC
 * gelegt, das ist in Europe/Berlin immer derselbe Tag.
 */
export function formatCalendarDate(date: Date): string {
  return CALENDAR_DATE_FORMATTER.format(new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate(), 12)));
}
