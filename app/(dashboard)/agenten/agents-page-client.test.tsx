import React from 'react';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AgentsPageClient } from './agents-page-client';

jest.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: jest.fn() }) }));
// Zählt, wie oft das Modul ausgewertet wird (ein statischer Import würde schon beim Import der Seite zählen)
function builderLoads() {
  return (globalThis as { __builderLoads?: number }).__builderLoads ?? 0;
}
jest.mock('@/components/agent-builder/AgentBuilder', () => {
  (globalThis as { __builderLoads?: number }).__builderLoads = builderLoads() + 1;
  return {
    AgentBuilder: ({ onClose }: { onClose: () => void }) => (
      <button type="button" onClick={onClose}>
        Builder schließen
      </button>
    ),
  };
});
jest.mock('next/link', () => ({
  __esModule: true,
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

const AGENTS = [
  { id: 'a1', name: 'Mahnungs-Agent', beschreibung: 'Verschickt Zahlungserinnerungen', status: 'aktiv' },
  { id: 'a2', name: 'Berichts-Agent', beschreibung: 'Monatlicher Bericht', status: 'pausiert' },
  { id: 'a3', name: 'Neuer Entwurf', status: 'entwurf' },
];

describe('AgentsPageClient (neues Layout)', () => {
  beforeEach(() => {
    global.fetch = jest.fn().mockResolvedValue({ ok: true, json: async () => AGENTS }) as unknown as typeof fetch;
  });

  // Der Assistent (sieben Schritte) gehört nicht ins Bundle der Übersicht, sondern wird erst beim Öffnen geladen.
  // Steht vorn, weil das Modul nach dem ersten Laden im Registry der Testdatei bleibt.
  it('lädt den Agent-Assistenten erst beim Öffnen des Builders', async () => {
    const user = userEvent.setup();
    render(<AgentsPageClient />);
    await screen.findByText('Mahnungs-Agent');
    expect(builderLoads()).toBe(0);

    await user.click(screen.getByRole('button', { name: 'Neuer Agent' }));

    expect(await screen.findByRole('button', { name: 'Builder schließen' })).toBeInTheDocument();
    expect(builderLoads()).toBe(1);
  });

  it('zeigt die Agenten mit Status-Zählern in der Rail und den primären Button in der Top-Bar', async () => {
    render(<AgentsPageClient />);

    expect(await screen.findByText('Mahnungs-Agent')).toBeInTheDocument();
    expect(screen.getByTestId('filter-aktiv')).toHaveTextContent('1');
    expect(screen.getByTestId('filter-all')).toHaveTextContent('3');
    expect(screen.getByRole('link', { name: /Ergebnisse/ })).toHaveAttribute('href', '/agenten/results');
    expect(screen.getByRole('button', { name: 'Neuer Agent' })).toHaveAttribute('id', 'create-agent-btn');
    // Die alte Seitenüberschrift entfällt, sie steht jetzt in Rail und Breadcrumb
    expect(screen.queryByText('KI-Agenten Overview')).not.toBeInTheDocument();
  });

  it('filtert über die Status-Einträge der Rail', async () => {
    const user = userEvent.setup();
    render(<AgentsPageClient />);
    await screen.findByText('Mahnungs-Agent');

    await user.click(screen.getByTestId('filter-pausiert'));

    expect(screen.getByText('Berichts-Agent')).toBeInTheDocument();
    expect(screen.queryByText('Mahnungs-Agent')).not.toBeInTheDocument();
    expect(screen.getByTestId('filter-pausiert')).toHaveAttribute('aria-pressed', 'true');
  });

  it('sucht über die Top-Bar in Name und Beschreibung', async () => {
    const user = userEvent.setup();
    render(<AgentsPageClient />);
    await screen.findByText('Mahnungs-Agent');

    await user.click(screen.getByRole('button', { name: 'Suchen' }));
    await user.type(screen.getByTestId('search-input'), 'monatlicher');

    expect(screen.getByText('Berichts-Agent')).toBeInTheDocument();
    expect(screen.queryByText('Mahnungs-Agent')).not.toBeInTheDocument();
  });

  it('wechselt in den Builder und wieder zurück', async () => {
    const user = userEvent.setup();
    render(<AgentsPageClient />);
    await screen.findByText('Mahnungs-Agent');

    await user.click(screen.getByRole('button', { name: 'Neuer Agent' }));
    expect(await screen.findByRole('button', { name: 'Builder schließen' })).toBeInTheDocument();
    // Im Builder gibt es weder Status-Filter noch den Neuer-Agent-Button
    expect(screen.queryByTestId('filter-aktiv')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Builder schließen' }));
    await waitFor(() => expect(screen.getByText('Mahnungs-Agent')).toBeInTheDocument());
    expect(within(document.body).getByTestId('filter-aktiv')).toBeInTheDocument();
  });
});
