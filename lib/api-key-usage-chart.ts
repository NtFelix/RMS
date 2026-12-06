/**
 * Reine Hilfsfunktionen für die Diagramme der API-Key-Nutzung (GH-1873): Zeitachse, Beschriftung und die Daten
 * des gestapelten Gesamtdiagramms. Kein Zugriff auf Umgebung oder Netzwerk, damit Server und Browser sie nutzen können.
 */
import type {
  ApiKeyUsageGranularity,
  ApiKeyUsageKeyReport,
  ApiKeyUsageSeriesPoint,
} from './api-key-usage';

const DAY_MS = 86_400_000;
const DAY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/;

function parseDay(value: string): number | null {
  const m = DAY_PATTERN.exec(value);
  if (!m) return null;
  const t = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Number.isNaN(t) ? null : t;
}

function toIsoDay(t: number): string {
  return new Date(t).toISOString().slice(0, 10);
}

/** Montag der Kalenderwoche (ISO) als JJJJ-MM-TT. Unlesbare Werte kommen unverändert zurück. */
export function startOfIsoWeek(date: string): string {
  const t = parseDay(date);
  if (t === null) return date;
  const daysSinceMonday = (new Date(t).getUTCDay() + 6) % 7;
  return toIsoDay(t - daysSinceMonday * DAY_MS);
}

/**
 * Einheitliches Bucket-Datum je Auflösung: Wochen und Tage als JJJJ-MM-TT (auch wenn der Endpoint Zeitstempel liefert),
 * 8-Stunden-Buckets behalten ihre Uhrzeit. Unlesbare Werte kommen unverändert zurück.
 */
export function toBucketDate(date: string, granularity: ApiKeyUsageGranularity): string {
  if (granularity === 'week') return startOfIsoWeek(date);
  if (granularity === 'day') {
    const t = parseDay(date);
    return t === null ? date : toIsoDay(t);
  }
  return date;
}

/**
 * Lückenlose Zeitachse für Tage und Wochen. Bei 8-Stunden-Buckets ist das Zeitformat nicht festgelegt, deshalb bleibt
 * die Achse leer und es zählen nur Buckets, für die es Daten gibt.
 */
export function buildTimeAxis(dateFrom: string, dateTo: string, granularity: ApiKeyUsageGranularity): string[] {
  if (granularity === '8h') return [];
  const from = parseDay(dateFrom);
  const to = parseDay(dateTo);
  if (from === null || to === null || to < from) return [];

  const step = granularity === 'week' ? 7 * DAY_MS : DAY_MS;
  let cursor = granularity === 'week' ? parseDay(startOfIsoWeek(dateFrom)) ?? from : from;
  const axis: string[] = [];
  while (cursor <= to) {
    axis.push(toIsoDay(cursor));
    cursor += step;
  }
  return axis;
}

/** Beschriftung eines Buckets. `long` liefert die Form für den Tooltip. */
export function formatBucketLabel(date: string, granularity: ApiKeyUsageGranularity, long = false): string {
  const m = DAY_PATTERN.exec(date);
  if (!m) return date;
  const [, year, month, day, hour, minute] = m;
  const dayMonth = `${day}.${month}.`;

  if (granularity === 'week') return long ? `Woche ab ${dayMonth}${year}` : dayMonth;
  if (granularity === '8h' && hour !== undefined) return `${dayMonth} ${hour}:${minute}`;
  return long ? `${dayMonth}${year}` : dayMonth;
}

export const USAGE_METRICS = ['request_count', 'error_count', 'rows_returned_sum', 'query_count_sum'] as const;
export type UsageMetric = (typeof USAGE_METRICS)[number];

export const USAGE_METRIC_LABELS: Record<UsageMetric, string> = {
  request_count: 'Anfragen',
  error_count: 'Fehler',
  rows_returned_sum: 'Zeilen',
  query_count_sum: 'Queries',
};

/** Anzahl einzeln dargestellter Keys. Alle weiteren werden zu einem Segment „Weitere“ zusammengefasst. */
export const MAX_STACKED_KEYS = 7;

export interface StackedChartSegment {
  /** Schlüssel in den Datenzeilen (s0, s1, …, other) */
  dataKey: string;
  label: string;
  total: number;
}

export interface StackedChartData {
  segments: StackedChartSegment[];
  rows: Array<Record<string, string | number>>;
}

function metricOf(point: ApiKeyUsageSeriesPoint, metric: UsageMetric): number {
  return point[metric] ?? 0;
}

/**
 * Baut die Daten für das gestapelte Balkendiagramm: je Zeitbucket eine Zeile, je Key ein Segment. Keys ohne Werte
 * für die Kennzahl entfallen, bei mehr als MAX_STACKED_KEYS Keys wandern die kleinsten in „Weitere“.
 */
export function buildStackedChartData(
  keys: ApiKeyUsageKeyReport[],
  metric: UsageMetric,
  axis: string[] = []
): StackedChartData {
  const ranked = keys
    .map((key) => ({
      key,
      total: key.series.reduce((sum, point) => sum + metricOf(point, metric), 0),
    }))
    .filter((entry) => entry.total > 0)
    .sort((a, b) => b.total - a.total || a.key.name.localeCompare(b.key.name, 'de'));

  const shown = ranked.slice(0, MAX_STACKED_KEYS);
  const rest = ranked.slice(MAX_STACKED_KEYS);

  const segments: StackedChartSegment[] = shown.map((entry, index) => ({
    dataKey: `s${index}`,
    label: entry.key.name || 'Ohne Namen',
    total: entry.total,
  }));
  if (rest.length > 0) {
    segments.push({
      dataKey: 'other',
      label: `Weitere (${rest.length})`,
      total: rest.reduce((sum, entry) => sum + entry.total, 0),
    });
  }

  const valuesByDate = new Map<string, Record<string, number>>();
  const addValue = (date: string, dataKey: string, value: number) => {
    const row = valuesByDate.get(date) ?? {};
    row[dataKey] = (row[dataKey] ?? 0) + value;
    valuesByDate.set(date, row);
  };

  shown.forEach((entry, index) => {
    for (const point of entry.key.series) addValue(point.date, `s${index}`, metricOf(point, metric));
  });
  for (const entry of rest) {
    for (const point of entry.key.series) addValue(point.date, 'other', metricOf(point, metric));
  }

  const dates = Array.from(new Set([...axis, ...valuesByDate.keys()])).sort();
  const rows = dates.map((date) => {
    const row: Record<string, string | number> = { date };
    for (const segment of segments) row[segment.dataKey] = valuesByDate.get(date)?.[segment.dataKey] ?? 0;
    return row;
  });

  return { segments, rows };
}
