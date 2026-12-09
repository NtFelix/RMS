import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderToString } from 'react-dom/server';
import { AgentResultsView } from './AgentResultsView';

jest.mock('next/link', () => ({
  __esModule: true,
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

// Protokolliert jeden Render des Detailbereichs (Zwischen-Renders sieht man im DOM nicht, weil Effekte noch im selben
// Task laufen)
const detailRenders: Array<{ isLoading: boolean; hasDetails: boolean }> = [];
jest.mock('./AgentRunDetail', () => {
  const actual = jest.requireActual('./AgentRunDetail');
  return {
    ...actual,
    AgentRunDetail: (props: { isLoading?: boolean; runDetails: unknown }) => {
      detailRenders.push({ isLoading: !!props.isLoading, hasDetails: props.runDetails !== null });
      return actual.AgentRunDetail(props);
    },
  };
});

const AGENTS = [
  { id: 'a1', name: 'Mahnungs-Agent', status: 'aktiv', icon: '📨' },
  { id: 'a2', name: 'Berichts-Agent', status: 'aktiv' },
];

function mockFetch() {
  const fetchMock = jest.fn(async (url: string) => {
    if (url === '/api/agents') return { ok: true, json: async () => AGENTS };
    if (url.startsWith('/api/agents/runs?')) return { ok: true, json: async () => [] };
    return { ok: true, json: async () => null };
  });
  global.fetch = fetchMock as unknown as typeof fetch;
  return fetchMock;
}

describe('AgentResultsView (neues Layout)', () => {
  it('bietet Agent- und Status-Filter in der Rail und lädt die Läufe neu', async () => {
    const fetchMock = mockFetch();
    const user = userEvent.setup();
    render(<AgentResultsView />);

    await user.click(await screen.findByRole('button', { name: '🤖 Berichts-Agent' }));
    await user.click(screen.getByRole('button', { name: 'Fehler' }));

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith('/api/agents/runs?agent_id=a2&status=fehler'),
    );
    expect(screen.getByRole('link', { name: 'Agenten' })).toHaveAttribute('href', '/agenten');
    expect(screen.getByText('Keine Agent-Ausführungen gefunden.')).toBeInTheDocument();
    // Die alte Seitenüberschrift mit dem Agenten-Select entfällt
    expect(screen.queryByText('Agent Ausführungsergebnisse')).not.toBeInTheDocument();
  });

  it('übernimmt den Agenten aus der URL als aktiven Rail-Eintrag', async () => {
    mockFetch();
    render(<AgentResultsView initialAgentId="a1" />);

    expect(await screen.findByRole('button', { name: '📨 Mahnungs-Agent' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Alle Agenten' })).toHaveAttribute('aria-pressed', 'false');
  });

  // Die Läufe werden direkt nach dem Mounten geladen: bis dahin Platzhalter statt der Leer-Hinweise (sonst blitzt
  // "Keine Agent-Ausführungen gefunden" auf und die Höhe springt).
  // jsdom führt Effekte beim Rendern aus, der allererste Render (auch das Server-HTML) ist nur so zu prüfen
  it('rendert zuerst die Platzhalter, nicht die Leer-Hinweise (Server-HTML)', () => {
    mockFetch();
    const html = renderToString(<AgentResultsView />);

    expect(html).toContain('animate-pulse');
    expect(html).not.toContain('Keine Agent-Ausführungen gefunden.');
    expect(html).not.toContain('Keine Ausführung ausgewählt');
  });

  it('zeigt vor der Antwort der Läufe Platzhalter statt der Leer-Hinweise', async () => {
    let resolveRuns: (value: unknown) => void = () => {};
    global.fetch = jest.fn(async (url: string) => {
      if (url === '/api/agents') return { ok: true, json: async () => AGENTS };
      if (url.startsWith('/api/agents/runs?')) {
        await new Promise((resolve) => {
          resolveRuns = resolve;
        });
        return { ok: true, json: async () => [] };
      }
      return { ok: true, json: async () => null };
    }) as unknown as typeof fetch;

    const { container } = render(<AgentResultsView />);

    expect(screen.queryByText('Keine Agent-Ausführungen gefunden.')).not.toBeInTheDocument();
    expect(screen.queryByText('Keine Ausführung ausgewählt')).not.toBeInTheDocument();
    expect(container.querySelectorAll('.animate-pulse').length).toBeGreaterThan(0);

    resolveRuns(undefined);
    expect(await screen.findByText('Keine Agent-Ausführungen gefunden.')).toBeInTheDocument();
    expect(screen.getByText('Keine Ausführung ausgewählt')).toBeInTheDocument();
  });

  it('wechselt nach dem Laden der Läufe ohne Leer-Hinweis zu den Details des ersten Laufs', async () => {
    const RUN = { id: 'r1', status: 'abgeschlossen', ausfuehrungs_typ: 'manuell', auth_mode: 'user' };
    let resolveDetails: (value: unknown) => void = () => {};
    const fetchMock = jest.fn(async (url: string) => {
      if (url === '/api/agents') return { ok: true, json: async () => AGENTS };
      if (url.startsWith('/api/agents/runs?')) return { ok: true, json: async () => [RUN] };
      if (url === '/api/agents/runs/r1') {
        await new Promise((resolve) => {
          resolveDetails = resolve;
        });
        return { ok: true, json: async () => ({ ...RUN, nachrichten: [] }) };
      }
      return { ok: true, json: async () => null };
    });
    global.fetch = fetchMock as unknown as typeof fetch;

    detailRenders.length = 0;
    render(<AgentResultsView />);

    // Erst wenn die Details angefragt sind (Läufe geladen, Auswahl gesetzt), steht der Lauf fest
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/agents/runs/r1'));
    expect(screen.getByText('Lade Ausführungsdetails...')).toBeInTheDocument();
    expect(screen.queryByText('Keine Ausführung ausgewählt')).not.toBeInTheDocument();
    resolveDetails(undefined);
    expect(await screen.findByText(/Run ID: r1/)).toBeInTheDocument();
    // Auch kein Zwischen-Render, den man im DOM nicht sieht: Leer-Zustand (nicht ladend, kein Lauf) kommt nie vor
    expect(detailRenders).not.toContainEqual({ isLoading: false, hasDetails: false });
    expect(detailRenders[0]).toEqual({ isLoading: true, hasDetails: false });
  });
});
