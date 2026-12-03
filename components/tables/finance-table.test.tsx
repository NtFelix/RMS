import React from 'react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { FinanceTable, type FinanceSortKey, type SortDirection } from './finance-table';

// Alle Daten sind synthetisch.
jest.mock('@/hooks/use-toast', () => ({ toast: jest.fn(), useToast: () => ({ toast: jest.fn() }) }));
jest.mock('@/app/finanzen-actions', () => ({ toggleFinanceStatusAction: jest.fn() }));
jest.mock('@/components/finance/finance-context-menu', () => ({
  FinanceContextMenu: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

const finances = [
  { id: '1', name: 'Beispielmiete', betrag: 1000, ist_einnahmen: true, datum: '2023-01-05', wohnung_id: 'w1', Wohnungen: { name: 'Wohnung A' } },
  { id: '2', name: 'Beispielreparatur', betrag: 250.5, ist_einnahmen: false, datum: '2023-01-02', wohnung_id: 'w2', Wohnungen: { name: 'Wohnung B' }, dokument_id: 'd1' },
  { id: '3', name: 'Beispielgebühr', betrag: 40, ist_einnahmen: false, datum: '2023-02-01' },
];
const wohnungen = [{ id: 'w1', name: 'Wohnung A' }, { id: 'w2', name: 'Wohnung B' }];

const rowNames = () =>
  screen
    .getAllByRole('row')
    .slice(1)
    .map((row) => within(row).queryByTitle(/^Beispiel/)?.textContent);

describe('FinanceTable', () => {
  it('sortiert ohne Vorgabe nach Datum absteigend und kennzeichnet die Spalte mit aria-sort', () => {
    render(<FinanceTable finances={finances} wohnungen={wohnungen} filter="Alle Transaktionen" searchQuery="" hasMore={false} />);

    expect(rowNames()).toEqual(['Beispielgebühr', 'Beispielmiete', 'Beispielreparatur']);
    expect(screen.getByRole('columnheader', { name: /Datum/ })).toHaveAttribute('aria-sort', 'descending');
    expect(screen.getByRole('columnheader', { name: /Bezeichnung/ })).not.toHaveAttribute('aria-sort');
  });

  it('ein Klick auf den Spaltenkopf schaltet die eigene Sortierung um', async () => {
    const user = userEvent.setup();
    render(<FinanceTable finances={finances} wohnungen={wohnungen} filter="Alle Transaktionen" searchQuery="" hasMore={false} />);

    await user.click(screen.getByRole('button', { name: /Bezeichnung/ }));
    expect(screen.getByRole('columnheader', { name: /Bezeichnung/ })).toHaveAttribute('aria-sort', 'ascending');
    expect(rowNames()).toEqual(['Beispielgebühr', 'Beispielmiete', 'Beispielreparatur']);

    await user.click(screen.getByRole('button', { name: /Bezeichnung/ }));
    expect(screen.getByRole('columnheader', { name: /Bezeichnung/ })).toHaveAttribute('aria-sort', 'descending');
    expect(rowNames()).toEqual(['Beispielreparatur', 'Beispielmiete', 'Beispielgebühr']);
  });

  it('gesteuerte Sortierung: zeigt den Zustand von außen und meldet Änderungen, ohne selbst umzuschalten', async () => {
    const user = userEvent.setup();
    const onSortChange = jest.fn<void, [FinanceSortKey, SortDirection]>();
    render(
      <FinanceTable
        finances={finances}
        wohnungen={wohnungen}
        filter="Alle Transaktionen"
        searchQuery=""
        hasMore={false}
        sortKey="betrag"
        sortDirection="asc"
        onSortChange={onSortChange}
      />
    );

    expect(rowNames()).toEqual(['Beispielgebühr', 'Beispielreparatur', 'Beispielmiete']);
    expect(screen.getByRole('columnheader', { name: /Betrag/ })).toHaveAttribute('aria-sort', 'ascending');

    // Gleiche Spalte: Richtung umkehren
    await user.click(screen.getByRole('button', { name: /Betrag/ }));
    expect(onSortChange).toHaveBeenLastCalledWith('betrag', 'desc');
    // Andere Spalte: aufsteigend beginnen
    await user.click(screen.getByRole('button', { name: /Wohnung/ }));
    expect(onSortChange).toHaveBeenLastCalledWith('wohnung', 'asc');

    // Der Zustand gehört der Seite: ohne neue Props ändert sich die Anzeige nicht
    expect(screen.getByRole('columnheader', { name: /Betrag/ })).toHaveAttribute('aria-sort', 'ascending');
  });

  it('Spaltenköpfe sind per Tastatur bedienbar', async () => {
    const user = userEvent.setup();
    const onSortChange = jest.fn();
    render(
      <FinanceTable finances={finances} wohnungen={wohnungen} filter="Alle Transaktionen" searchQuery="" hasMore={false}
        sortKey="datum" sortDirection="desc" onSortChange={onSortChange} />
    );

    screen.getByRole('button', { name: /Typ/ }).focus();
    await user.keyboard('{Enter}');

    expect(onSortChange).toHaveBeenCalledWith('typ', 'asc');

    // Leertaste sortiert genau einmal (keydown, damit die Seite nicht mitscrollt)
    onSortChange.mockClear();
    screen.getByRole('button', { name: /Betrag/ }).focus();
    await user.keyboard(' ');
    expect(onSortChange).toHaveBeenCalledTimes(1);
    expect(onSortChange).toHaveBeenCalledWith('betrag', 'asc');
  });

  it('die Checkbox sitzt in einem Flex-Wrapper und die Zellen sind einzeilig mit Tooltip', () => {
    render(<FinanceTable finances={finances} wohnungen={wohnungen} filter="Alle Transaktionen" searchQuery="" hasMore={false} />);

    const checkbox = screen.getByRole('checkbox', { name: 'Transaktion Beispielmiete auswählen' });
    expect(checkbox.parentElement).toHaveClass('flex', 'items-center');
    expect(checkbox.closest('td')).not.toHaveClass('flex');

    const name = screen.getByTitle('Beispielmiete');
    expect(name).toHaveClass('truncate');
    expect(name.closest('td')).not.toHaveClass('flex');
    expect(screen.getByTitle('Wohnung A')).toHaveClass('truncate');
    expect(screen.getByTitle('Dokument angehängt')).toBeInTheDocument();
  });

  it('formatiert das Datum deutsch, auch ohne Datum', () => {
    render(<FinanceTable finances={finances} wohnungen={wohnungen} filter="Alle Transaktionen" searchQuery="" hasMore={false} />);

    expect(screen.getByText('05.01.2023')).toBeInTheDocument();
    expect(screen.getByText('01.02.2023')).toBeInTheDocument();
  });

  it('öffnet eine Zeile mit Klick und mit Enter, aber nicht mit Enter in der Checkbox', async () => {
    const user = userEvent.setup();
    const onEdit = jest.fn();
    render(<FinanceTable finances={finances} wohnungen={wohnungen} filter="Alle Transaktionen" searchQuery="" hasMore={false} onEdit={onEdit} />);

    const row = screen.getByText('Beispielmiete').closest('tr') as HTMLElement;
    expect(row).toHaveAttribute('tabindex', '0');

    await user.click(row);
    expect(onEdit).toHaveBeenCalledTimes(1);

    row.focus();
    await user.keyboard('{Enter}');
    expect(onEdit).toHaveBeenCalledTimes(2);

    screen.getByRole('checkbox', { name: 'Transaktion Beispielmiete auswählen' }).focus();
    await user.keyboard('{Enter}');
    expect(onEdit).toHaveBeenCalledTimes(2);
  });

  it('ohne Berechtigung zum Bearbeiten ist die Zeile weder klickbar noch fokussierbar', async () => {
    const user = userEvent.setup();
    const onEdit = jest.fn();
    render(<FinanceTable finances={finances} wohnungen={wohnungen} filter="Alle Transaktionen" searchQuery="" hasMore={false} onEdit={onEdit} canEdit={false} />);

    const row = screen.getByText('Beispielmiete').closest('tr') as HTMLElement;
    expect(row).not.toHaveAttribute('tabindex');
    await user.click(row);
    expect(onEdit).not.toHaveBeenCalled();
  });

  it('wählt Zeilen über die Checkboxen und meldet die Auswahl', async () => {
    const user = userEvent.setup();
    const onSelectionChange = jest.fn();
    render(
      <FinanceTable finances={finances} wohnungen={wohnungen} filter="Alle Transaktionen" searchQuery="" hasMore={false}
        selectedFinances={new Set()} onSelectionChange={onSelectionChange} />
    );

    await user.click(screen.getByRole('checkbox', { name: 'Alle Transaktionen auswählen' }));
    expect(onSelectionChange).toHaveBeenLastCalledWith(new Set(['1', '2', '3']));
  });

  it('zeigt den Leerzustand ohne Transaktionen', () => {
    render(<FinanceTable finances={[]} wohnungen={wohnungen} filter="Alle Transaktionen" searchQuery="" hasMore={false} />);

    expect(screen.getByText('Keine Transaktionen gefunden')).toBeInTheDocument();
  });
});
