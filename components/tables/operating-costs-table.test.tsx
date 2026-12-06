import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { OperatingCostsTable } from './operating-costs-table';
import { useModalStore } from '@/hooks/use-modal-store';
import type { OptimizedNebenkosten } from '@/types/optimized-betriebskosten';

// The Abrechnung/Overview/Zaehler modals are loaded via next/dynamic and pull in a lot of
// unrelated dependencies; the table itself doesn't need them rendered for these tests.
jest.mock('next/dynamic', () => () => {
  const DynamicNoop = () => null;
  DynamicNoop.displayName = 'DynamicNoop';
  return DynamicNoop;
});

const mockUseModalStore = useModalStore as jest.MockedFunction<typeof useModalStore>;

const baseItem: OptimizedNebenkosten = {
  id: 'nk1',
  startdatum: '2023-01-01',
  enddatum: '2023-12-31',
  nebenkostenart: ['Strom'],
  betrag: [120],
  berechnungsart: ['pro Flaeche'],
  zaehlerkosten: null,
  zaehlerverbrauch: null,
  haeuser_id: 'h1',
  erstellt_von: 'u1',
  haus_name: 'Haus A',
  gesamt_flaeche: 100,
  anzahl_wohnungen: 2,
  anzahl_mieter: 3,
};

describe('OperatingCostsTable', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockUseModalStore.mockReturnValue({
      openOperatingCostsOverviewModal: jest.fn(),
    } as any);
  });

  describe('360-Tage badge', () => {
    it('shows a "360 Tage" badge next to the Zeitraum for a 360-day settlement', () => {
      render(
        <OperatingCostsTable
          nebenkosten={[{ ...baseItem, rechenbasis: '360_tage' }]}
          onDeleteItem={jest.fn()}
          ownerName="Owner"
          allHaeuser={[]}
        />
      );

      expect(screen.getByText('360 Tage')).toBeInTheDocument();
    });

    it('does not show the badge for a calendar-days settlement', () => {
      render(
        <OperatingCostsTable
          nebenkosten={[{ ...baseItem, rechenbasis: 'kalendertage' }]}
          onDeleteItem={jest.fn()}
          ownerName="Owner"
          allHaeuser={[]}
        />
      );

      expect(screen.queryByText('360 Tage')).not.toBeInTheDocument();
    });

    it('does not show the badge when rechenbasis is not set (existing settlements)', () => {
      render(
        <OperatingCostsTable
          nebenkosten={[baseItem]}
          onDeleteItem={jest.fn()}
          ownerName="Owner"
          allHaeuser={[]}
        />
      );

      expect(screen.queryByText('360 Tage')).not.toBeInTheDocument();
    });
  });

  describe('Sortierung', () => {
    const items: OptimizedNebenkosten[] = [
      { ...baseItem, id: 'nk-a', haus_name: 'Haus Zeta', startdatum: '2022-01-01', enddatum: '2022-12-31' },
      { ...baseItem, id: 'nk-b', haus_name: 'Haus Alpha', startdatum: '2024-01-01', enddatum: '2024-12-31' },
    ];

    const renderTable = (props: Partial<React.ComponentProps<typeof OperatingCostsTable>> = {}) =>
      render(<OperatingCostsTable nebenkosten={items} onDeleteItem={jest.fn()} ownerName="Owner" allHaeuser={[]} {...props} />);

    const houseOrder = () => screen.getAllByText(/^Haus (Alpha|Zeta)$/).map((el) => el.textContent);

    it('sorts by Zeitraum descending by default and marks the column with aria-sort', () => {
      renderTable();

      expect(screen.getByRole('columnheader', { name: /Zeitraum/ })).toHaveAttribute('aria-sort', 'descending');
      expect(houseOrder()).toEqual(['Haus Alpha', 'Haus Zeta']);
    });

    it('toggles the sort by clicking a column header when it is not controlled', async () => {
      const user = userEvent.setup();
      renderTable();

      await user.click(screen.getByRole('button', { name: /^Haus$/ }));
      expect(screen.getByRole('columnheader', { name: /Haus/ })).toHaveAttribute('aria-sort', 'ascending');
      expect(houseOrder()).toEqual(['Haus Alpha', 'Haus Zeta']);

      await user.click(screen.getByRole('button', { name: /^Haus$/ }));
      expect(screen.getByRole('columnheader', { name: /Haus/ })).toHaveAttribute('aria-sort', 'descending');
      expect(houseOrder()).toEqual(['Haus Zeta', 'Haus Alpha']);
    });

    it('follows the controlled sort and reports header clicks to the owner', async () => {
      const user = userEvent.setup();
      const onSortChange = jest.fn();
      renderTable({ sortKey: 'haus', sortDirection: 'desc', onSortChange });

      expect(houseOrder()).toEqual(['Haus Zeta', 'Haus Alpha']);

      // Gleiche Spalte: Richtung wechselt, die Tabelle ändert die Reihenfolge nicht selbst
      await user.click(screen.getByRole('button', { name: /^Haus$/ }));
      expect(onSortChange).toHaveBeenCalledWith('haus', 'asc');
      expect(houseOrder()).toEqual(['Haus Zeta', 'Haus Alpha']);

      // Andere Spalte: beginnt aufsteigend
      await user.click(screen.getByRole('button', { name: /Zählerkosten/ }));
      expect(onSortChange).toHaveBeenLastCalledWith('zaehlerkosten', 'asc');
    });
  });

  describe('Zeilen', () => {
    it('opens the edit dialog with Enter on the focused row, but not from inner controls', async () => {
      const user = userEvent.setup();
      const onEdit = jest.fn();
      render(
        <OperatingCostsTable nebenkosten={[baseItem]} onEdit={onEdit} onDeleteItem={jest.fn()} ownerName="Owner" allHaeuser={[]} />
      );

      const row = screen.getByRole('row', { name: /Haus A/ });
      row.focus();
      await user.keyboard('{Enter}');
      expect(onEdit).toHaveBeenCalledWith(baseItem);

      onEdit.mockClear();
      await user.click(screen.getByLabelText('Abrechnung auswählen'));
      await user.keyboard('{Enter}');
      expect(onEdit).not.toHaveBeenCalled();
    });

    it('reports the selection to the owner instead of showing its own action bar', async () => {
      const user = userEvent.setup();
      const onSelectionChange = jest.fn();
      render(
        <OperatingCostsTable
          nebenkosten={[baseItem]}
          onDeleteItem={jest.fn()}
          ownerName="Owner"
          allHaeuser={[]}
          selectedItems={new Set()}
          onSelectionChange={onSelectionChange}
        />
      );

      await user.click(screen.getByLabelText('Abrechnung auswählen'));

      expect(onSelectionChange).toHaveBeenCalledWith(new Set(['nk1']));
      expect(screen.queryByText('Exportieren')).not.toBeInTheDocument();
    });

    it('keeps the amount on one line with the number of positions beside it', () => {
      render(
        <OperatingCostsTable
          nebenkosten={[{ ...baseItem, nebenkostenart: ['Strom', 'Wasser'], betrag: [100, 20] }]}
          onDeleteItem={jest.fn()}
          ownerName="Owner"
          allHaeuser={[]}
        />
      );

      const amount = screen.getByText(/120,00/);
      expect(amount.parentElement).toHaveClass('whitespace-nowrap');
      expect(amount.parentElement).toHaveTextContent('2 Positionen');
    });
  });
});
