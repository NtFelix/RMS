import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AgentResultsView } from './AgentResultsView';

jest.mock('next/link', () => ({
  __esModule: true,
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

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
});
