import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { FinanceBulkActionBar } from './finance-bulk-action-bar';

// Alle Daten sind synthetisch.
jest.mock('@/hooks/use-toast', () => ({ toast: jest.fn() }));

const renderBar = (overrides: Partial<React.ComponentProps<typeof FinanceBulkActionBar>> = {}) => {
  const props = {
    selectedFinances: new Set(['1', '2']),
    wohnungsMap: { w1: 'Wohnung A' },
    onClearSelection: jest.fn(),
    onExport: jest.fn(),
    onDelete: jest.fn().mockResolvedValue(undefined),
    ...overrides,
  };
  render(<FinanceBulkActionBar {...props} />);
  return props;
};

describe('FinanceBulkActionBar (Auswahl-Pille)', () => {
  it('rendert nichts ohne Auswahl', () => {
    renderBar({ selectedFinances: new Set() });

    expect(screen.queryByRole('toolbar')).not.toBeInTheDocument();
  });

  it('zählt die Auswahl mit der richtigen Einzahl/Mehrzahl', () => {
    renderBar({ selectedFinances: new Set(['1']) });
    expect(screen.getByRole('toolbar', { name: 'Aktionen für die Auswahl' })).toHaveTextContent('1 Transaktion ausgewählt');
  });

  it('zeigt die Massenaktionen und hebt die Auswahl auf', async () => {
    const user = userEvent.setup();
    const props = renderBar();

    const pill = screen.getByRole('toolbar', { name: 'Aktionen für die Auswahl' });
    expect(pill).toHaveTextContent('2 Transaktionen ausgewählt');
    ['Wohnung zuweisen', 'Typ ändern', 'Exportieren', 'Löschen (2)'].forEach((name) =>
      expect(within(pill).getByRole('button', { name })).toBeInTheDocument()
    );

    await user.click(within(pill).getByRole('button', { name: 'Auswahl aufheben' }));
    expect(props.onClearSelection).toHaveBeenCalled();
  });

  it('Exportieren ruft den Export auf', async () => {
    const user = userEvent.setup();
    const props = renderBar();

    await user.click(screen.getByRole('button', { name: 'Exportieren' }));
    expect(props.onExport).toHaveBeenCalled();
  });

  it('Löschen fragt erst nach und löscht erst nach der Bestätigung', async () => {
    const user = userEvent.setup();
    const props = renderBar();

    await user.click(screen.getByRole('button', { name: 'Löschen (2)' }));
    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent('2 ausgewählte Transaktionen löschen');
    expect(props.onDelete).not.toHaveBeenCalled();

    await user.click(within(dialog).getByRole('button', { name: 'Löschen bestätigen' }));
    expect(props.onDelete).toHaveBeenCalledTimes(1);
  });

  it('ohne Rechte sind Zuweisen, Typ ändern und Löschen gesperrt, Exportieren nicht', () => {
    renderBar({ canEdit: false, canDelete: false });

    expect(screen.getByRole('button', { name: 'Wohnung zuweisen' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Typ ändern' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Löschen (2)' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Exportieren' })).toBeEnabled();
  });

  it('Wohnung zuweisen öffnet den Dialog mit der Auswahl der Wohnungen', async () => {
    const user = userEvent.setup();
    renderBar();

    await user.click(screen.getByRole('button', { name: 'Wohnung zuweisen' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/Weisen Sie 2 ausgewählten Transaktionen eine Wohnung zu/)).toBeInTheDocument();
  });
});
