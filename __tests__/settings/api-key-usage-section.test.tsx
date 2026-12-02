import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ApiKeyUsageSection from '@/components/settings/api-keys/api-key-usage-section';

/**
 * Stabilität der Auswertung (GH-1873): Pillen, Auswahl und Daten dürfen beim Nachladen nicht springen.
 * Diagramme und Bewegungseffekte werden ersetzt, geprüft wird nur die Zustandslogik der Section.
 * Alle Namen und Werte sind fiktiv.
 */

jest.mock('next/dynamic', () => () => {
  const Stub = () => <div data-testid="chart-stub" />;
  return Stub;
});

jest.mock('framer-motion', () => {
  const strip = ({ layout, layoutId, transition, ...rest }: Record<string, unknown>) => rest;
  return {
    motion: {
      button: ({ children, ...props }: Record<string, unknown>) => <button {...strip(props)}>{children as React.ReactNode}</button>,
      div: ({ children, ...props }: Record<string, unknown>) => <div {...strip(props)}>{children as React.ReactNode}</div>,
    },
  };
});

interface Deferred {
  url: URL;
  signal?: AbortSignal | null;
  resolve: (body: unknown, status?: number) => void;
}

const pending: Deferred[] = [];

function keysResponse(url: URL) {
  return {
    date_from: url.searchParams.get('date_from'),
    date_to: url.searchParams.get('date_to'),
    granularity: url.searchParams.get('granularity'),
    keys: [
      {
        id: 'key-a',
        name: 'Buchhaltung',
        key_prefix: 'mie_live_aaaa',
        status: 'aktiv',
        totals: {
          request_count: 3, error_count: 0, query_time_sum_ms: 0, query_time_avg_ms: 0,
          rows_returned_sum: 0, query_count_sum: 0, response_time_avg_ms: 0,
        },
        series: [],
      },
    ],
  };
}

beforeEach(() => {
  pending.length = 0;
  global.fetch = jest.fn((input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), 'http://localhost');
    return new Promise<Response>((resolve, reject) => {
      init?.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
      pending.push({
        url,
        signal: init?.signal,
        resolve: (body, status = 200) => resolve(new Response(JSON.stringify(body), { status })),
      });
    });
  }) as unknown as typeof fetch;
});

async function answerLatest(status = 200) {
  const last = pending[pending.length - 1];
  await act(async () => {
    last.resolve(status === 200 ? keysResponse(last.url) : { error: 'Boom' }, status);
  });
}

const pressed = (group: string) =>
  within(screen.getByRole('group', { name: group }))
    .getAllByRole('button')
    .filter((b) => b.getAttribute('aria-pressed') === 'true')
    .map((b) => b.textContent);

const click = (group: string, label: string) =>
  userEvent.click(within(screen.getByRole('group', { name: group })).getByRole('button', { name: label }));

describe('ApiKeyUsageSection – Stabilität', () => {
  it('zeigt das Skeleton nur beim ersten Laden und lässt Daten und Pillen beim Wechsel stehen', async () => {
    const { container } = render(<ApiKeyUsageSection />);
    expect(container.querySelector('.animate-pulse')).not.toBeNull();

    await answerLatest();
    expect(await screen.findByText('Verlauf aller Keys')).toBeInTheDocument();

    await click('Zeitraum', '90 Tage');

    // Während des Nachladens: keine Skeletons, Gesamtdiagramm und Kennzahl-Pillen bleiben, Bereich ist als beschäftigt markiert.
    expect(container.querySelector('.animate-pulse')).toBeNull();
    expect(screen.getByText('Verlauf aller Keys')).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Kennzahl' })).toBeInTheDocument();
    expect(container.querySelector('[aria-busy="true"]')).not.toBeNull();

    await answerLatest();
    await waitFor(() => expect(container.querySelector('[aria-busy="true"]')).toBeNull());
  });

  it('behält die Kennzahl-Auswahl über das Nachladen hinweg', async () => {
    render(<ApiKeyUsageSection />);
    await answerLatest();
    await screen.findByText('Verlauf aller Keys');

    await click('Kennzahl', 'Fehler');
    expect(pressed('Kennzahl')).toEqual(['Fehler']);

    await click('Zeitraum', '7 Tage');
    expect(pressed('Kennzahl')).toEqual(['Fehler']);
    await answerLatest();
    expect(pressed('Kennzahl')).toEqual(['Fehler']);
  });

  it('setzt die Auflösung beim Zeitraumwechsel sofort zurück und löst sie nicht später wieder aus', async () => {
    render(<ApiKeyUsageSection />);
    await answerLatest();
    await screen.findByText('Verlauf aller Keys');

    await click('Auflösung', 'Woche');
    await answerLatest();
    expect(pressed('Auflösung')).toEqual(['Woche']);

    await click('Zeitraum', '7 Tage');
    expect(pressed('Auflösung')).toEqual(['8 Std.']);
    await answerLatest();

    await click('Zeitraum', '90 Tage');
    // „Woche“ war nur im 30-Tage-Zeitraum gewählt und darf nicht von selbst zurückkehren.
    expect(pressed('Auflösung')).toEqual(['Tag']);
    expect(pending[pending.length - 1].url.searchParams.get('granularity')).toBe('day');
  });

  it('löst pro Wechsel genau eine Anfrage aus und bricht überholte ab', async () => {
    render(<ApiKeyUsageSection />);
    await answerLatest();
    await screen.findByText('Verlauf aller Keys');
    const before = pending.length;

    await click('Zeitraum', '7 Tage'); // 8h
    await click('Zeitraum', '90 Tage'); // day

    expect(pending.length - before).toBe(2);
    expect(pending[before].signal?.aborted).toBe(true);
    expect(pending[before + 1].signal?.aborted).toBe(false);
    expect(pending[before + 1].url.searchParams.get('granularity')).toBe('day');
  });

  it('zeigt bei einem Fehler keine veralteten Daten und lädt über „Erneut versuchen“ neu', async () => {
    render(<ApiKeyUsageSection />);
    await answerLatest();
    await screen.findByText('Verlauf aller Keys');

    await click('Zeitraum', '7 Tage');
    await answerLatest(500);

    expect(await screen.findByRole('alert')).toHaveTextContent('Boom');
    expect(screen.queryByText('Verlauf aller Keys')).toBeNull();
    // Die Pillen bleiben bedienbar und zeigen die letzte Auswahl.
    expect(pressed('Zeitraum')).toEqual(['7 Tage']);

    const calls = pending.length;
    await userEvent.click(screen.getByRole('button', { name: 'Erneut versuchen' }));
    expect(pending.length).toBe(calls + 1);
    await answerLatest();
    expect(await screen.findByText('Verlauf aller Keys')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('berechnet den Zeitraum in UTC, auch über eine Zeitumstellung hinweg', async () => {
    // 26.10.2026 01:30 Berlin (Winterzeit): sieben Tage zurück liegt noch in der Sommerzeit. Lokale Datumsarithmetik
    // ergäbe wegen der Stunde Unterschied den 18.10. statt des 19.10.
    jest.useFakeTimers({
      now: new Date('2026-10-26T00:30:00Z'),
      doNotFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'setImmediate', 'clearImmediate', 'nextTick', 'queueMicrotask', 'performance'],
    });
    try {
      render(<ApiKeyUsageSection />);
      await click('Zeitraum', '7 Tage');

      const url = pending[pending.length - 1].url;
      expect(url.searchParams.get('date_to')).toBe('2026-10-26');
      expect(url.searchParams.get('date_from')).toBe('2026-10-19');
    } finally {
      jest.useRealTimers();
    }
  });
});
