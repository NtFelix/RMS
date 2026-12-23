import type { ApiKeyUsageKeyReport } from './api-key-usage';
import {
  buildStackedChartData,
  buildTimeAxis,
  formatBucketLabel,
  MAX_STACKED_KEYS,
  startOfIsoWeek,
  toBucketDate,
} from './api-key-usage-chart';

/** Fiktive Keys und Werte; nur Testdaten. */
function report(id: string, name: string, series: Array<[string, number, number?]>): ApiKeyUsageKeyReport {
  return {
    id,
    name,
    key_prefix: null,
    status: 'aktiv',
    totals: {
      request_count: 0,
      error_count: 0,
      query_time_sum_ms: 0,
      query_time_avg_ms: 0,
      rows_returned_sum: 0,
      query_count_sum: 0,
      response_time_avg_ms: 0,
    },
    series: series.map(([date, requests, errors = 0]) => ({
      date,
      request_count: requests,
      error_count: errors,
      rows_returned_sum: requests * 2,
      query_count_sum: requests,
    })),
  };
}

describe('startOfIsoWeek', () => {
  it('liefert den Montag der Woche, auch für Sonntag und Montag selbst', () => {
    expect(startOfIsoWeek('2026-11-01')).toBe('2026-10-26'); // Sonntag
    expect(startOfIsoWeek('2026-11-02')).toBe('2026-11-02'); // Montag
    expect(startOfIsoWeek('2026-11-04')).toBe('2026-11-02'); // Mittwoch
  });

  it('akzeptiert Zeitangaben und gibt Unlesbares unverändert zurück', () => {
    expect(startOfIsoWeek('2026-11-04 16:00:00')).toBe('2026-11-02');
    expect(startOfIsoWeek('kein Datum')).toBe('kein Datum');
  });
});

describe('toBucketDate', () => {
  it('vereinheitlicht Tage auf JJJJ-MM-TT, auch wenn der Endpoint Zeitstempel liefert', () => {
    expect(toBucketDate('2026-11-01', 'day')).toBe('2026-11-01');
    expect(toBucketDate('2026-11-01T00:00:00Z', 'day')).toBe('2026-11-01');
    expect(toBucketDate('2026-11-01 00:00:00', 'day')).toBe('2026-11-01');
  });

  it('setzt Wochen auf den Montag und lässt 8-Stunden-Buckets unverändert', () => {
    expect(toBucketDate('2026-11-01T10:00:00Z', 'week')).toBe('2026-10-26');
    expect(toBucketDate('2026-11-01 08:00:00', '8h')).toBe('2026-11-01 08:00:00');
  });

  it('gibt unlesbare Werte unverändert zurück', () => {
    expect(toBucketDate('gestern', 'day')).toBe('gestern');
  });
});

describe('buildTimeAxis', () => {
  it('füllt Tage lückenlos von Start bis Ende', () => {
    expect(buildTimeAxis('2026-11-01', '2026-11-03', 'day')).toEqual(['2026-11-01', '2026-11-02', '2026-11-03']);
  });

  it('beginnt Wochen am Montag der Startwoche', () => {
    expect(buildTimeAxis('2026-11-01', '2026-11-16', 'week')).toEqual(['2026-10-26', '2026-11-02', '2026-11-09', '2026-11-16']);
  });

  it('liefert für 8-Stunden-Buckets und ungültige Bereiche eine leere Achse', () => {
    expect(buildTimeAxis('2026-11-01', '2026-11-03', '8h')).toEqual([]);
    expect(buildTimeAxis('2026-11-03', '2026-11-01', 'day')).toEqual([]);
    expect(buildTimeAxis('x', 'y', 'day')).toEqual([]);
  });
});

describe('formatBucketLabel', () => {
  it('formatiert je Auflösung kurz und lang', () => {
    expect(formatBucketLabel('2026-11-04', 'day')).toBe('04.11.');
    expect(formatBucketLabel('2026-11-04', 'day', true)).toBe('04.11.2026');
    expect(formatBucketLabel('2026-11-02', 'week', true)).toBe('Woche ab 02.11.2026');
    expect(formatBucketLabel('2026-11-04 16:00:00', '8h')).toBe('04.11. 16:00');
  });

  it('gibt unlesbare Werte unverändert zurück', () => {
    expect(formatBucketLabel('abc', 'day')).toBe('abc');
  });
});

describe('buildStackedChartData', () => {
  it('stapelt je Zeitbucket die Werte der Keys und sortiert Segmente nach Summe', () => {
    const data = buildStackedChartData(
      [
        report('a', 'Alpha', [['2026-11-01', 2], ['2026-11-02', 3]]),
        report('b', 'Beta', [['2026-11-02', 10]]),
      ],
      'request_count'
    );

    expect(data.segments.map((s) => [s.dataKey, s.label, s.total])).toEqual([
      ['s0', 'Beta', 10],
      ['s1', 'Alpha', 5],
    ]);
    expect(data.rows).toEqual([
      { date: '2026-11-01', s0: 0, s1: 2 },
      { date: '2026-11-02', s0: 10, s1: 3 },
    ]);
  });

  it('füllt Lücken über die Zeitachse mit 0', () => {
    const data = buildStackedChartData(
      [report('a', 'Alpha', [['2026-11-01', 4], ['2026-11-03', 1]])],
      'request_count',
      ['2026-11-01', '2026-11-02', '2026-11-03']
    );

    expect(data.rows.map((r) => r.s0)).toEqual([4, 0, 1]);
  });

  it('lässt Keys ohne Werte für die gewählte Kennzahl weg', () => {
    const data = buildStackedChartData(
      [report('a', 'Alpha', [['2026-11-01', 4, 0]]), report('b', 'Beta', [['2026-11-01', 6, 2]])],
      'error_count'
    );

    expect(data.segments.map((s) => s.label)).toEqual(['Beta']);
  });

  it('fasst Keys über dem Limit zu „Weitere“ zusammen', () => {
    const many = Array.from({ length: MAX_STACKED_KEYS + 2 }, (_, i) =>
      report(`k${i}`, `Key ${i}`, [['2026-11-01', 100 - i]])
    );
    const data = buildStackedChartData(many, 'request_count');

    expect(data.segments).toHaveLength(MAX_STACKED_KEYS + 1);
    const other = data.segments[data.segments.length - 1];
    expect(other).toMatchObject({ dataKey: 'other', label: 'Weitere (2)' });
    // die zwei kleinsten Keys: 100-7 und 100-8
    expect(other.total).toBe(93 + 92);
    expect(data.rows[0].other).toBe(93 + 92);
  });

  it('liefert ohne Daten keine Segmente', () => {
    expect(buildStackedChartData([report('a', 'Alpha', [])], 'request_count')).toEqual({ segments: [], rows: [] });
  });
});
