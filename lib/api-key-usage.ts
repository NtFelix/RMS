/**
 * Nutzungsauswertung pro API-Key (GH-1873). Die Rohdaten liefert ein PostHog-Endpoint (Zeitbuckets je Key). Dieses Modul
 * liest nur die dort definierten Spalten, filtert hart auf die übergebene Organisation und baut daraus die Antwort.
 * Die Antwort enthält ausschließlich die Felder unten; Request-Metadaten wie IP-Adressen werden nie übernommen.
 */

import { toBucketDate } from './api-key-usage-chart';

/** 'week' wird aus Tages-Buckets zusammengesetzt; der PostHog-Endpoint bekommt dafür 'day'. */
export const API_KEY_USAGE_GRANULARITIES = ['day', '8h', 'week'] as const;
export type ApiKeyUsageGranularity = (typeof API_KEY_USAGE_GRANULARITIES)[number];

/** Längster Zeitraum, den die Auswertung in einer Anfrage umfasst (Tage). */
export const API_KEY_USAGE_MAX_DAYS = 366;

/** Standard-Endpoint-ID. Über POSTHOG_API_KEY_USAGE_ENDPOINT_ID überschreibbar (siehe PR-Beschreibung). */
const DEFAULT_API_KEY_USAGE_ENDPOINT_ID = 'api_key_usage';

/** Eine Zeile des PostHog-Endpoints: ein Zeitbucket für einen API-Key. */
export interface ApiKeyUsageBucketRow {
  date: string;
  org_id: string;
  api_key_id: string;
  request_count: number;
  error_count: number;
  /** Summe der Query-Zeit in Millisekunden */
  query_time_sum_ms: number;
  /** Durchschnittliche Query-Zeit in Millisekunden je Query */
  query_time_avg_ms: number;
  rows_returned_sum: number;
  query_count_sum: number;
  /** Durchschnittliche Gesamtantwortzeit in Millisekunden je Anfrage */
  response_time_avg_ms: number;
}

export interface ApiKeyUsageKeyInput {
  id: string;
  name: string;
  key_prefix: string | null;
  status: string;
}

export interface ApiKeyUsageTotals {
  request_count: number;
  error_count: number;
  query_time_sum_ms: number;
  query_time_avg_ms: number;
  rows_returned_sum: number;
  query_count_sum: number;
  response_time_avg_ms: number;
}

export interface ApiKeyUsageSeriesPoint {
  date: string;
  request_count: number;
  error_count: number;
  rows_returned_sum: number;
  query_count_sum: number;
}

export interface ApiKeyUsageKeyReport {
  id: string;
  name: string;
  key_prefix: string | null;
  status: string;
  totals: ApiKeyUsageTotals;
  series: ApiKeyUsageSeriesPoint[];
}

/** Konfiguration fehlt (Env-Variable nicht gesetzt). Wird in der Route als 500 beantwortet. */
export class ApiKeyUsageConfigError extends Error {
  constructor() {
    super('API key usage is not configured');
    this.name = 'ApiKeyUsageConfigError';
  }
}

/** Der Endpoint hat nicht geantwortet oder einen Fehler gemeldet. Wird in der Route als 502 beantwortet. */
export class ApiKeyUsageUpstreamError extends Error {
  constructor(public readonly status: number | null) {
    super('API key usage upstream failed');
    this.name = 'ApiKeyUsageUpstreamError';
  }
}

export function getApiKeyUsageEndpointId(): string {
  return process.env.POSTHOG_API_KEY_USAGE_ENDPOINT_ID || DEFAULT_API_KEY_USAGE_ENDPOINT_ID;
}

function toNumber(value: unknown): number {
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) ? n : 0;
}

function toStringValue(value: unknown): string {
  return typeof value === 'string' ? value : value == null ? '' : String(value);
}

/**
 * Übernimmt genau die erwarteten Spalten einer Zeile. Unbekannte Spalten (z. B. IP-Adressen) werden verworfen.
 */
export function toApiKeyUsageBucketRow(raw: Record<string, unknown>): ApiKeyUsageBucketRow {
  return {
    date: toStringValue(raw.date),
    org_id: toStringValue(raw.org_id),
    api_key_id: toStringValue(raw.api_key_id),
    request_count: toNumber(raw.request_count),
    error_count: toNumber(raw.error_count),
    query_time_sum_ms: toNumber(raw.query_time_sum_ms),
    query_time_avg_ms: toNumber(raw.query_time_avg_ms),
    rows_returned_sum: toNumber(raw.rows_returned_sum),
    query_count_sum: toNumber(raw.query_count_sum),
    response_time_avg_ms: toNumber(raw.response_time_avg_ms),
  };
}

/** Akzeptiert die Antwortform mit `columns` + `results` ebenso wie eine Liste von Objekten. */
export function parsePostHogEndpointResult(result: unknown): Record<string, unknown>[] {
  if (Array.isArray(result)) {
    return result.filter((r): r is Record<string, unknown> => typeof r === 'object' && r !== null);
  }
  if (result && typeof result === 'object') {
    const { columns, results } = result as { columns?: unknown; results?: unknown };
    if (Array.isArray(results)) {
      const cols = Array.isArray(columns) ? columns.map((c) => String(c)) : [];
      return results.map((row) => {
        if (Array.isArray(row)) {
          const obj: Record<string, unknown> = {};
          cols.forEach((col, idx) => {
            obj[col] = row[idx];
          });
          return obj;
        }
        return (typeof row === 'object' && row !== null ? row : {}) as Record<string, unknown>;
      });
    }
  }
  return [];
}

export interface FetchApiKeyUsageParams {
  orgId: string;
  dateFrom: string;
  dateTo: string;
  granularity: ApiKeyUsageGranularity;
}

/**
 * Ruft den PostHog-Endpoint mit der serverseitig ermittelten Organisations-ID auf. Die Zugangsdaten kommen
 * ausschließlich aus Umgebungsvariablen und werden nicht geloggt.
 */
export async function fetchApiKeyUsageBuckets(params: FetchApiKeyUsageParams): Promise<ApiKeyUsageBucketRow[]> {
  const host = (process.env.POSTHOG_HOST?.trim() || 'https://eu.posthog.com').replace(/\/+$/, '');
  const projectId = process.env.POSTHOG_PROJECT_ID?.trim();
  const apiKey = process.env.POSTHOG_PERSONAL_API_KEY?.trim();
  if (!projectId || !apiKey) {
    throw new ApiKeyUsageConfigError();
  }

  const endpointId = getApiKeyUsageEndpointId().trim();
  const url = `${host}/api/projects/${encodeURIComponent(projectId)}/endpoints/${encodeURIComponent(endpointId)}/run`;

  let response: Response;
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        variables: {
          date_from: params.dateFrom,
          date_to: params.dateTo,
          org_id: params.orgId,
          granularity: params.granularity === 'week' ? 'day' : params.granularity,
        },
      }),
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    throw new ApiKeyUsageUpstreamError(null);
  }

  if (!response.ok) {
    console.error('API key usage endpoint returned status', response.status);
    throw new ApiKeyUsageUpstreamError(response.status);
  }

  let json: unknown;
  try {
    json = await response.json();
  } catch {
    throw new ApiKeyUsageUpstreamError(response.status);
  }

  return parsePostHogEndpointResult(json).map(toApiKeyUsageBucketRow);
}

/** Gewichteter Durchschnitt; ohne Gewicht (z. B. keine Anfragen) ist das Ergebnis 0. */
function weightedAverage(pairs: { value: number; weight: number }[]): number {
  let weightSum = 0;
  let valueSum = 0;
  for (const { value, weight } of pairs) {
    weightSum += weight;
    valueSum += value * weight;
  }
  return weightSum > 0 ? valueSum / weightSum : 0;
}

function emptyTotals(): ApiKeyUsageTotals {
  return {
    request_count: 0,
    error_count: 0,
    query_time_sum_ms: 0,
    query_time_avg_ms: 0,
    rows_returned_sum: 0,
    query_count_sum: 0,
    response_time_avg_ms: 0,
  };
}

/**
 * Baut die Auswertung je Key. Nur Zeilen der übergebenen Organisation zählen (harte Filterung, nicht nur im Client).
 * Keys ohne Zeilen erscheinen mit Nullwerten. Durchschnitte werden über die Buckets gewichtet: Query-Zeit mit der
 * Anzahl Queries, Antwortzeit mit der Anzahl Anfragen.
 */
export function buildApiKeyUsageReport(
  keys: ApiKeyUsageKeyInput[],
  buckets: ApiKeyUsageBucketRow[],
  orgId: string,
  granularity: ApiKeyUsageGranularity = 'day'
): ApiKeyUsageKeyReport[] {
  const ownRows = buckets.filter((row) => row.org_id === orgId);

  const rowsByKey = new Map<string, ApiKeyUsageBucketRow[]>();
  for (const row of ownRows) {
    const list = rowsByKey.get(row.api_key_id) ?? [];
    list.push(row);
    rowsByKey.set(row.api_key_id, list);
  }

  const reports: ApiKeyUsageKeyReport[] = keys.map((key) => {
    const rows = rowsByKey.get(key.id) ?? [];
    const totals = emptyTotals();

    const seriesByDate = new Map<string, ApiKeyUsageSeriesPoint>();
    for (const row of rows) {
      totals.request_count += row.request_count;
      totals.error_count += row.error_count;
      totals.query_time_sum_ms += row.query_time_sum_ms;
      totals.rows_returned_sum += row.rows_returned_sum;
      totals.query_count_sum += row.query_count_sum;

      // Wochen entstehen aus Tages-Buckets (Montag als Datum); Tage werden auf JJJJ-MM-TT vereinheitlicht,
      // damit sie zur Zeitachse des Diagramms passen, auch wenn der Endpoint Zeitstempel liefert.
      const bucketDate = toBucketDate(row.date, granularity);
      const point = seriesByDate.get(bucketDate) ?? {
        date: bucketDate,
        request_count: 0,
        error_count: 0,
        rows_returned_sum: 0,
        query_count_sum: 0,
      };
      point.request_count += row.request_count;
      point.error_count += row.error_count;
      point.rows_returned_sum += row.rows_returned_sum;
      point.query_count_sum += row.query_count_sum;
      seriesByDate.set(bucketDate, point);
    }

    totals.query_time_avg_ms = weightedAverage(
      rows.map((r) => ({ value: r.query_time_avg_ms, weight: r.query_count_sum }))
    );
    totals.response_time_avg_ms = weightedAverage(
      rows.map((r) => ({ value: r.response_time_avg_ms, weight: r.request_count }))
    );

    const series = Array.from(seriesByDate.values()).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));

    return {
      id: key.id,
      name: key.name,
      key_prefix: key.key_prefix,
      status: key.status,
      totals,
      series,
    };
  });

  return reports.sort((a, b) => b.totals.request_count - a.totals.request_count || a.name.localeCompare(b.name, 'de'));
}

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export type ApiKeyUsageRangeResult =
  | { ok: true; dateFrom: string; dateTo: string; granularity: ApiKeyUsageGranularity }
  | { ok: false; error: string };

function isValidIsoDate(value: string): boolean {
  if (!DATE_PATTERN.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

/**
 * Prüft Zeitraum und Granularität aus der Anfrage. Fehlende Werte bekommen Standardwerte (30 Tage bis heute).
 */
export function parseApiKeyUsageRange(
  searchParams: URLSearchParams,
  now: Date = new Date()
): ApiKeyUsageRangeResult {
  const today = now.toISOString().slice(0, 10);
  const dateTo = searchParams.get('date_to') ?? today;
  const dateFrom =
    searchParams.get('date_from') ?? new Date(now.getTime() - 30 * 86_400_000).toISOString().slice(0, 10);

  if (!isValidIsoDate(dateFrom) || !isValidIsoDate(dateTo)) {
    return { ok: false, error: 'Ungültiges Datumsformat (erwartet: JJJJ-MM-TT).' };
  }
  const spanDays = (Date.parse(`${dateTo}T00:00:00Z`) - Date.parse(`${dateFrom}T00:00:00Z`)) / 86_400_000;
  if (spanDays < 0) {
    return { ok: false, error: 'Das Enddatum liegt vor dem Startdatum.' };
  }
  if (spanDays > API_KEY_USAGE_MAX_DAYS) {
    return { ok: false, error: `Der Zeitraum darf maximal ${API_KEY_USAGE_MAX_DAYS} Tage umfassen.` };
  }

  const granularityParam = searchParams.get('granularity') ?? 'day';
  if (!(API_KEY_USAGE_GRANULARITIES as readonly string[]).includes(granularityParam)) {
    return { ok: false, error: 'Ungültige Granularität.' };
  }

  return { ok: true, dateFrom, dateTo, granularity: granularityParam as ApiKeyUsageGranularity };
}
