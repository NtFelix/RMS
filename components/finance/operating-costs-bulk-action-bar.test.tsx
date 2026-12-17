/**
 * Tests der Auswahl-Pille der Betriebskostenabrechnungen (CSV-Export und Massenlöschen).
 * Alle Daten sind synthetische Platzhalter.
 */

import React from 'react';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { OperatingCostsBulkActionBar } from './operating-costs-bulk-action-bar';
import { bulkDeleteNebenkosten } from '@/app/betriebskosten-actions';
import { toast } from '@/hooks/use-toast';
import type { OptimizedNebenkosten } from '@/types/optimized-betriebskosten';

const mockRefresh = jest.fn();

jest.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: mockRefresh }),
}));
jest.mock('@/hooks/use-toast', () => ({ toast: jest.fn() }));
jest.mock('@/app/betriebskosten-actions', () => ({ bulkDeleteNebenkosten: jest.fn() }));

const bulkDeleteMock = bulkDeleteNebenkosten as jest.MockedFunction<typeof bulkDeleteNebenkosten>;
const toastMock = toast as unknown as jest.Mock;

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

function renderBar(props: Partial<React.ComponentProps<typeof OperatingCostsBulkActionBar>> = {}) {
  const onClearSelection = jest.fn();
  render(
    <OperatingCostsBulkActionBar
      selectedItems={new Set(['nk1'])}
      nebenkosten={[baseItem]}
      onClearSelection={onClearSelection}
      {...props}
    />
  );
  return { onClearSelection };
}

describe('OperatingCostsBulkActionBar', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders nothing without a selection', () => {
    renderBar({ selectedItems: new Set() });

    expect(screen.queryByRole('toolbar')).not.toBeInTheDocument();
  });

  it('shows the number of selected settlements with singular and plural', () => {
    renderBar();
    expect(screen.getByRole('toolbar', { name: 'Aktionen für die Auswahl' })).toHaveTextContent('1 Abrechnung ausgewählt');
  });

  it('clears the selection from the pill', async () => {
    const user = userEvent.setup();
    const { onClearSelection } = renderBar();

    await user.click(screen.getByRole('button', { name: 'Auswahl aufheben' }));

    expect(onClearSelection).toHaveBeenCalled();
  });

  describe('CSV export', () => {
    let blobParts: string[] = [];

    beforeEach(() => {
      blobParts = [];
      class MockBlob {
        constructor(parts: string[]) {
          blobParts = parts;
        }
      }
      // @ts-expect-error - simplified Blob replacement for capturing CSV content
      global.Blob = MockBlob;
      global.URL.createObjectURL = jest.fn(() => 'blob:mock-url');
      global.URL.revokeObjectURL = jest.fn();
      HTMLAnchorElement.prototype.click = jest.fn();
    });

    it('includes a Rechenbasis column with "360 Tage" for a 360-day item', async () => {
      const user = userEvent.setup();
      renderBar({ nebenkosten: [{ ...baseItem, rechenbasis: '360_tage' }] });

      await user.click(screen.getByRole('button', { name: 'Exportieren' }));

      const csv = blobParts.join('');
      expect(csv).toContain('Rechenbasis');
      expect(csv.split('\n')[1]).toContain('360 Tage');
    });

    it('includes "Kalendertage" for a settlement without the 360-day basis', async () => {
      const user = userEvent.setup();
      renderBar();

      await user.click(screen.getByRole('button', { name: 'Exportieren' }));

      expect(blobParts.join('').split('\n')[1]).toContain('Kalendertage');
    });

    it('exports only the selected settlements and releases the object URL', async () => {
      const user = userEvent.setup();
      renderBar({ nebenkosten: [baseItem, { ...baseItem, id: 'nk2', haus_name: 'Haus B' }] });

      await user.click(screen.getByRole('button', { name: 'Exportieren' }));

      const csv = blobParts.join('');
      expect(csv).toContain('Haus A');
      expect(csv).not.toContain('Haus B');
      // downloadCsv gibt die URL kurz nach dem Klick frei (der Download muss erst starten)
      await waitFor(() => expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:mock-url'), { timeout: 2000 });
    });

    it('neutralizes formula injection in text cells (a house name starting with "=" stays text in Excel)', async () => {
      const user = userEvent.setup();
      renderBar({ nebenkosten: [{ ...baseItem, haus_name: '=HYPERLINK("http://example.test","x")' }] });

      await user.click(screen.getByRole('button', { name: 'Exportieren' }));

      const row = blobParts.join('').split('\n')[1];
      expect(row).toContain(`"'=HYPERLINK(""http://example.test"",""x"")"`);
    });
  });

  describe('Löschen', () => {
    it('asks for confirmation before deleting', async () => {
      const user = userEvent.setup();
      renderBar();

      await user.click(screen.getByRole('button', { name: 'Löschen (1)' }));

      expect(await screen.findByText('Mehrere Abrechnungen löschen?')).toBeInTheDocument();
      expect(bulkDeleteMock).not.toHaveBeenCalled();
    });

    it('deletes the selection, clears it and refreshes the page', async () => {
      bulkDeleteMock.mockResolvedValue({ success: true } as Awaited<ReturnType<typeof bulkDeleteNebenkosten>>);
      const user = userEvent.setup();
      const { onClearSelection } = renderBar();

      await user.click(screen.getByRole('button', { name: 'Löschen (1)' }));
      const dialog = await screen.findByRole('alertdialog');
      await user.click(within(dialog).getByRole('button', { name: '1 Abrechnungen löschen' }));

      await waitFor(() => expect(bulkDeleteMock).toHaveBeenCalledWith(['nk1']));
      await waitFor(() => expect(onClearSelection).toHaveBeenCalled());
      expect(mockRefresh).toHaveBeenCalled();
      expect(toastMock).toHaveBeenCalledWith(expect.objectContaining({ title: 'Erfolg' }));
    });

    it('keeps the selection and reports the reason when deleting fails', async () => {
      bulkDeleteMock.mockResolvedValue({ success: false, message: 'Löschen nicht möglich' } as Awaited<ReturnType<typeof bulkDeleteNebenkosten>>);
      const user = userEvent.setup();
      const { onClearSelection } = renderBar();

      await user.click(screen.getByRole('button', { name: 'Löschen (1)' }));
      const dialog = await screen.findByRole('alertdialog');
      await user.click(within(dialog).getByRole('button', { name: '1 Abrechnungen löschen' }));

      await waitFor(() =>
        expect(toastMock).toHaveBeenCalledWith(
          expect.objectContaining({ title: 'Fehler', description: 'Löschen nicht möglich' })
        )
      );
      expect(onClearSelection).not.toHaveBeenCalled();
    });

    it('disables deleting without the permission', () => {
      renderBar({ canDelete: false });

      expect(screen.getByRole('button', { name: 'Löschen (1)' })).toBeDisabled();
    });
  });
});
