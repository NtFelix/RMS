import {
  buildApiKeyUsageReport,
  parseApiKeyUsageRange,
  parsePostHogEndpointResult,
  toApiKeyUsageBucketRow,
  type ApiKeyUsageBucketRow,
} from './api-key-usage';

/** Fiktive Kennungen; Werte sind Testdaten. */
function bucket(overrides: Partial<ApiKeyUsageBucketRow>): ApiKeyUsageBucketRow {
  return {
    date: '2026-11-01',
    org_id: 'org-A',
    api_key_id: 'key-a',
    request_count: 0,
    error_count: 0,
    query_time_sum_ms: 0,
    query_time_avg_ms: 0,
    rows_returned_sum: 0,
    query_count_sum: 0,
    response_time_avg_ms: 0,
    ...overrides,
  };
}

describe('buildApiKeyUsageReport', () => {
  const keys = [
    { id: 'key-a', name: 'Alpha', key_prefix: 'mie_live_aaaa', status: 'aktiv' },
    { id: 'key-b', name: 'Beta', key_prefix: 'mie_live_bbbb', status: 'aktiv' },
  ];

  it('gewichtet Durchschnittswerte über die Buckets (Query-Zeit je Query, Antwortzeit je Anfrage)', () => {
    const report = buildApiKeyUsageReport(
      keys,
      [
        bucket({ date: '2026-11-01', request_count: 10, query_count_sum: 10, query_time_avg_ms: 100, response_time_avg_ms: 200 }),
        bucket({ date: '2026-11-02', request_count: 30, query_count_sum: 30, query_time_avg_ms: 20, response_time_avg_ms: 400 }),
      ],
      'org-A'
    );
    const alpha = report.find((k) => k.id === 'key-a')!;

    // (100*10 + 20*30) / 40 = 40 ; (200*10 + 400*30) / 40 = 350
    expect(alpha.totals.query_time_avg_ms).toBeCloseTo(40);
    expect(alpha.totals.response_time_avg_ms).toBeCloseTo(350);
  });

  it('liefert für Keys ohne Zeilen Nullwerte und behält sie in der Liste', () => {
    const report = buildApiKeyUsageReport(keys, [bucket({ request_count: 5, query_count_sum: 5, api_key_id: 'key-a' })], 'org-A');
    const beta = report.find((k) => k.id === 'key-b')!;

    expect(beta.totals).toEqual({
      request_count: 0,
      error_count: 0,
      query_time_sum_ms: 0,
      query_time_avg_ms: 0,
      rows_returned_sum: 0,
      query_count_sum: 0,
      response_time_avg_ms: 0,
    });
    expect(beta.series).toEqual([]);
  });

  it('fasst Tages-Buckets mit Zeitstempel je Tag zusammen, damit sie zur Zeitachse passen', () => {
    const report = buildApiKeyUsageReport(
      keys,
      [
        bucket({ date: '2026-11-01T00:00:00Z', request_count: 4 }),
        bucket({ date: '2026-11-01', request_count: 6 }),
      ],
      'org-A',
      'day'
    );

    expect(report.find((k) => k.id === 'key-a')!.series).toEqual([
      { date: '2026-11-01', request_count: 10, error_count: 0, rows_returned_sum: 0, query_count_sum: 0 },
    ]);
  });

  it('verwirft Zeilen anderer Organisationen', () => {
    const report = buildApiKeyUsageReport(
      keys,
      [bucket({ org_id: 'org-B', request_count: 500 }), bucket({ org_id: 'org-A', request_count: 3 })],
      'org-A'
    );

    expect(report.find((k) => k.id === 'key-a')!.totals.request_count).toBe(3);
  });

  it('sortiert nach Anfragen absteigend, dann nach Name', () => {
    const report = buildApiKeyUsageReport(
      keys,
      [bucket({ api_key_id: 'key-b', request_count: 7 })],
      'org-A'
    );

    expect(report.map((k) => k.id)).toEqual(['key-b', 'key-a']);
  });
});

describe('toApiKeyUsageBucketRow', () => {
  it('übernimmt nur die bekannten Spalten und macht fehlende Zahlen zu 0', () => {
    const row = toApiKeyUsageBucketRow({
      date: '2026-11-01',
      org_id: 'org-A',
      api_key_id: 'key-a',
      request_count: '12',
      error_count: null,
      ip_address: '198.51.100.1',
    });

    expect(row.request_count).toBe(12);
    expect(row.error_count).toBe(0);
    expect(row).not.toHaveProperty('ip_address');
  });
});

describe('parsePostHogEndpointResult', () => {
  it('liest das Spaltenformat mit columns und results', () => {
    const rows = parsePostHogEndpointResult({ columns: ['date', 'request_count'], results: [['2026-11-01', 4]] });
    expect(rows).toEqual([{ date: '2026-11-01', request_count: 4 }]);
  });

  it('akzeptiert eine Liste von Objekten und liefert bei unbekannter Form eine leere Liste', () => {
    expect(parsePostHogEndpointResult([{ date: '2026-11-01' }])).toEqual([{ date: '2026-11-01' }]);
    expect(parsePostHogEndpointResult({ unexpected: true })).toEqual([]);
  });
});

describe('parseApiKeyUsageRange', () => {
  const now = new Date('2026-12-01T10:00:00Z');

  it('verwendet 30 Tage bis heute und Granularität day als Standard', () => {
    const result = parseApiKeyUsageRange(new URLSearchParams(), now);
    expect(result).toEqual({ ok: true, dateFrom: '2026-11-01', dateTo: '2026-12-01', granularity: 'day' });
  });

  it('akzeptiert 8h-Granularität', () => {
    const result = parseApiKeyUsageRange(new URLSearchParams('granularity=8h&date_from=2026-11-25&date_to=2026-12-01'), now);
    expect(result).toMatchObject({ ok: true, granularity: '8h' });
  });

  it('akzeptiert Wochen-Granularität', () => {
    const result = parseApiKeyUsageRange(new URLSearchParams('granularity=week&date_from=2026-09-01&date_to=2026-12-01'), now);
    expect(result).toMatchObject({ ok: true, granularity: 'week' });
  });

  it('lehnt ungültige Datumsangaben ab, auch wenn sie nur formal passen', () => {
    expect(parseApiKeyUsageRange(new URLSearchParams('date_from=2026-02-30'), now).ok).toBe(false);
    expect(parseApiKeyUsageRange(new URLSearchParams('date_to=yesterday'), now).ok).toBe(false);
  });

  it('lehnt Zeiträume über 366 Tage ab', () => {
    const result = parseApiKeyUsageRange(new URLSearchParams('date_from=2024-01-01&date_to=2026-01-01'), now);
    expect(result.ok).toBe(false);
  });
});
