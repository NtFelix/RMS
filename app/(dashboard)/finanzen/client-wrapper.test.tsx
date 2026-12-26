import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import FinanzenClientWrapper from './client-wrapper';
import { useModalStore } from '@/hooks/use-modal-store';

// Alle Daten sind synthetisch.
const mockRpc = jest.fn(() => Promise.resolve({
  data: [{ total_balance: 9600, total_income: 12000, total_expenses: 2400 }],
  error: null
}));

jest.mock('@supabase/ssr', () => ({
  createBrowserClient: jest.fn(() => ({
    rpc: mockRpc,
  })),
}));

jest.mock('@/hooks/use-modal-store');
jest.mock('@/hooks/use-debounce', () => ({
  useDebounce: (value: string) => value,
}));
// Der echte Hook liest die URL über den (hier statischen) useSearchParams-Mock und würde den Tab sofort zurücksetzen
jest.mock('@/hooks/use-tab-params', () => {
  const { useState } = jest.requireActual('react');
  return { useTabParams: (defaultValue: string) => useState(defaultValue) };
});

// Die Tabelle hat eigene Tests; hier zählt, welche Props die Seite ihr gibt
jest.mock('@/components/tables/finance-table', () => ({
  FinanceTable: ({ finances, sortKey, sortDirection, onSortChange, onEdit, onSelectionChange }: any) => (
    <div data-testid="finance-table">
      <div data-testid="sort-value">{`${sortKey}:${sortDirection}`}</div>
      <div data-testid="rows-count">{finances.length}</div>
      <button onClick={() => onSortChange?.('betrag', 'asc')}>Header sort</button>
      <button onClick={() => onEdit?.(finances[0])}>Edit first</button>
      <button onClick={() => onSelectionChange?.(new Set([finances[0].id]))}>Select first</button>
    </div>
  ),
}));
jest.mock('@/components/finance/finance-visualization', () => ({
  FinanceVisualization: () => <div data-testid="finance-visualization">Finance Visualization</div>,
}));

global.fetch = jest.fn();

describe('FinanzenClientWrapper (Rail-Layout)', () => {
  const mockOpenFinanceModal = jest.fn();
  const mockFetch = global.fetch as jest.MockedFunction<typeof fetch>;

  const mockFinances = [
    {
      id: '1',
      name: 'Rent Income',
      betrag: 1000,
      ist_einnahmen: true,
      datum: '2023-01-01',
      wohnung_id: 'w1',
      Wohnungen: { name: 'Apartment 1' }
    },
    {
      id: '2',
      name: 'Maintenance Cost',
      betrag: 200,
      ist_einnahmen: false,
      datum: '2023-01-02',
      wohnung_id: 'w2',
      Wohnungen: { name: 'Apartment 2' }
    }
  ];

  const mockWohnungen = [
    { id: 'w1', name: 'Apartment 1' },
    { id: 'w2', name: 'Apartment 2' }
  ];

  const mockSummaryData = {
    year: 2023,
    totalIncome: 12000,
    totalExpenses: 2400,
    totalCashflow: 9600,
    averageMonthlyIncome: 1000,
    averageMonthlyExpenses: 200,
    averageMonthlyCashflow: 800,
    yearlyProjection: 9600,
    monthsPassed: 12,
    monthlyData: {}
  };

  const defaultProps = {
    finances: mockFinances,
    wohnungen: mockWohnungen,
    summaryData: mockSummaryData,
  };

  const financeCalls = () =>
    mockFetch.mock.calls
      .map(([url]) => String(url))
      .filter((url) => url.startsWith('/api/finanzen?'));

  beforeEach(() => {
    jest.clearAllMocks();
    // Die Seite nutzt den statischen Zugriff useModalStore.getState()
    (useModalStore as unknown as { getState: jest.Mock }).getState = jest.fn(() => ({
      openFinanceModal: mockOpenFinanceModal,
    }));

    mockFetch.mockImplementation((url: string | Request | URL) => {
      const urlString = typeof url === 'string' ? url : 'url' in url ? url.url : url.toString();
      if (urlString.includes('/api/finanzen/years')) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve([2023, 2024]),
        } as Response);
      }
      if (urlString.includes('/api/finanzen/analytics')) {
        if (urlString.includes('action=summary')) {
          return Promise.resolve({ ok: true, json: () => Promise.resolve(mockSummaryData) } as Response);
        }
        return Promise.resolve({ ok: true, json: () => Promise.resolve([2023, 2024]) } as Response);
      }
      if (urlString.includes('/api/finanzen')) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve(mockFinances),
          headers: { get: (header: string) => (header === 'X-Total-Count' ? '2' : null) },
        } as unknown as Response);
      }
      return Promise.resolve({ ok: true, json: () => Promise.resolve([]) } as Response);
    });
  });

  describe('Layout', () => {
    it('füllt den Hauptbereich ohne Seitenüberschrift, Card-Kopf und Pill-Umschalter', async () => {
      const { container } = render(<FinanzenClientWrapper {...defaultProps} />);

      expect(container.firstChild).toHaveClass('flex', 'flex-col', 'min-h-full');
      expect(screen.queryByText('Finanzverwaltung')).not.toBeInTheDocument();
      expect(screen.queryByText('Verwalten Sie hier alle Ihre Einnahmen und Ausgaben')).not.toBeInTheDocument();
      expect(screen.queryByRole('heading', { name: 'Finanzen', level: 1 })).not.toBeInTheDocument();
      // Die Tabelle steht direkt im Arbeitsbereich
      expect(await screen.findByTestId('finance-table')).toBeInTheDocument();
    });

    it('zeigt Breadcrumb und Aktion in der Top-Bar', () => {
      render(<FinanzenClientWrapper {...defaultProps} />);

      const bar = screen.getByRole('banner');
      expect(bar).toHaveTextContent('Finanzen');
      expect(bar).toHaveTextContent('Transaktionen');
      expect(within(bar).getByRole('button', { name: 'Filter' })).toBeInTheDocument();
      expect(within(bar).getByRole('button', { name: /Sortiert nach Datum/ })).toBeInTheDocument();
      expect(within(bar).getByRole('button', { name: 'Suchen' })).toBeInTheDocument();
      expect(within(bar).getByRole('button', { name: 'Transaktion hinzufügen' })).toBeInTheDocument();
    });

    it('zeigt den Hinweis zum Ausweichjahr nur, wenn das aktuelle Jahr keine Daten hat', () => {
      const { rerender } = render(<FinanzenClientWrapper {...defaultProps} />);
      expect(screen.queryByText(/Daten aus 2022 werden angezeigt/)).not.toBeInTheDocument();

      rerender(<FinanzenClientWrapper {...defaultProps} isUsingFallbackYear initialYear={2022} currentYear={2023} />);
      expect(screen.getByText('Daten aus 2022 werden angezeigt')).toBeInTheDocument();
      expect(screen.getByText(/Für das aktuelle Jahr \(2023\)/)).toBeInTheDocument();
    });
  });

  describe('Secondary Rail', () => {
    it('nennt die Ansichten und markiert die aktive', () => {
      render(<FinanzenClientWrapper {...defaultProps} />);

      expect(screen.getByRole('heading', { name: 'Finanzen', level: 2 })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Transaktionen' })).toHaveAttribute('aria-pressed', 'true');
      expect(screen.getByRole('button', { name: 'Diagramme' })).toHaveAttribute('aria-pressed', 'false');
      expect(screen.getByRole('button', { name: 'Übersicht' })).toHaveAttribute('aria-pressed', 'false');
    });

    it('zeigt die Jahreskennzahlen aus den Server-Daten', () => {
      render(<FinanzenClientWrapper {...defaultProps} />);

      const monthly = screen.getByText('Ø pro Monat').closest('section') as HTMLElement;
      expect(within(monthly).getByText('Einnahmen').parentElement).toHaveTextContent(/1\.000\s€/);
      expect(within(monthly).getByText('Ausgaben').parentElement).toHaveTextContent(/200\s€/);
      expect(within(monthly).getByText('Cashflow').parentElement).toHaveTextContent(/800\s€/);

      const forecast = screen.getByText('Prognose').closest('section') as HTMLElement;
      expect(within(forecast).getByText('Jahresgewinn').parentElement).toHaveTextContent(/9\.600\s€/);
    });

    it('fehlende Server-Daten zählen als 0', () => {
      render(<FinanzenClientWrapper {...defaultProps} summaryData={null} />);

      const monthly = screen.getByText('Ø pro Monat').closest('section') as HTMLElement;
      expect(within(monthly).getByText('Einnahmen').parentElement).toHaveTextContent(/0\s€/);
    });

    it('zeigt die gefilterten Summen, sobald die Abfrage geantwortet hat', async () => {
      render(<FinanzenClientWrapper {...defaultProps} />);

      const filtered = screen.getByText('Gefiltert').closest('section') as HTMLElement;
      await waitFor(() => {
        expect(mockRpc).toHaveBeenCalledWith('get_filtered_financial_summary', expect.any(Object));
        expect(within(filtered).getByText('Saldo').parentElement).toHaveTextContent(/9\.600\s€/);
      });
      expect(within(filtered).getByText('Einnahmen').parentElement).toHaveTextContent(/12\.000\s€/);
      expect(within(filtered).getByText('Ausgaben').parentElement).toHaveTextContent(/2\.400\s€/);
    });

    it('der Typ-Schnellfilter lädt die Transaktionen mit dem gewählten Typ neu', async () => {
      const user = userEvent.setup();
      render(<FinanzenClientWrapper {...defaultProps} />);

      expect(screen.getByTestId('filter-all')).toHaveAttribute('aria-pressed', 'true');
      await user.click(screen.getByTestId('filter-income'));

      expect(screen.getByTestId('filter-income')).toHaveAttribute('aria-pressed', 'true');
      await waitFor(() => {
        expect(financeCalls().some((url) => url.includes('selectedType=Einnahme'))).toBe(true);
      });
    });
  });

  describe('Filter, Sortierung und Suche in der Top-Bar', () => {
    it('das Filtermenü bietet Typ, Jahr, Wohnung und Tags an und setzt Jahr und Wohnung', async () => {
      const user = userEvent.setup();
      render(<FinanzenClientWrapper {...defaultProps} initialAvailableYears={[2024, 2023]} />);

      await user.click(screen.getByRole('button', { name: 'Filter' }));
      const menu = await screen.findByRole('menu');
      ['Typ', 'Jahr', 'Wohnung', 'Tags'].forEach((label) => expect(within(menu).getByText(label)).toBeInTheDocument());
      expect(within(menu).getByRole('menuitemcheckbox', { name: /Miete/ })).toBeInTheDocument();

      await user.click(within(menu).getByRole('menuitemcheckbox', { name: '2023' }));
      await user.click(within(menu).getByRole('menuitemcheckbox', { name: /Apartment 2/ }));

      await waitFor(() => {
        const url = financeCalls().at(-1) ?? '';
        expect(url).toContain('selectedYear=2023');
        expect(url).toContain('selectedApartment=Apartment+2');
      });
      // Bei offenem Menü ist der Rest der Seite für Hilfstechnik ausgeblendet
      await user.keyboard('{Escape}');
      expect(await screen.findByRole('button', { name: 'Filter' })).toHaveTextContent('2');
    });

    it('"Filter zurücksetzen" nimmt alle Filter zurück', async () => {
      const user = userEvent.setup();
      render(<FinanzenClientWrapper {...defaultProps} />);

      await user.click(screen.getByTestId('filter-expense'));
      await user.click(screen.getByRole('button', { name: 'Filter' }));
      const menu = await screen.findByRole('menu');
      await user.click(within(menu).getByRole('menuitem', { name: 'Filter zurücksetzen' }));

      expect(screen.getByTestId('filter-all')).toHaveAttribute('aria-pressed', 'true');
    });

    it('Toolbar-Sortierung und Spaltenköpfe teilen sich den Zustand', async () => {
      const user = userEvent.setup();
      render(<FinanzenClientWrapper {...defaultProps} />);

      expect(await screen.findByTestId('sort-value')).toHaveTextContent('datum:desc');

      await user.click(screen.getByRole('button', { name: /Sortiert nach Datum/ }));
      await user.click(await screen.findByRole('menuitemradio', { name: 'Betrag' }));
      expect(screen.getByTestId('sort-value')).toHaveTextContent('betrag:desc');

      await user.click(screen.getByRole('button', { name: 'Header sort' }));
      expect(screen.getByTestId('sort-value')).toHaveTextContent('betrag:asc');
      expect(screen.getByRole('button', { name: /Sortiert nach Betrag/ })).toBeInTheDocument();
    });

    it('die Suche öffnet sich als Feld und löst das Neuladen mit dem Suchbegriff aus', async () => {
      const user = userEvent.setup();
      render(<FinanzenClientWrapper {...defaultProps} />);

      await user.click(screen.getByRole('button', { name: 'Suchen' }));
      await user.type(screen.getByTestId('search-input'), 'Miete');

      await waitFor(() => {
        expect(financeCalls().at(-1)).toContain('searchQuery=Miete');
      });
    });
  });

  describe('Aktionen', () => {
    it('öffnet das Transaktions-Modal über den primären Button', async () => {
      const user = userEvent.setup();
      render(<FinanzenClientWrapper {...defaultProps} />);

      await user.click(screen.getByRole('button', { name: 'Transaktion hinzufügen' }));

      expect(mockOpenFinanceModal).toHaveBeenCalledWith(undefined, mockWohnungen, expect.any(Function));
    });

    it('der primäre Button ist ohne Berechtigung deaktiviert', () => {
      render(<FinanzenClientWrapper {...defaultProps} canCreate={false} />);

      expect(screen.getByRole('button', { name: 'Transaktion hinzufügen' })).toBeDisabled();
    });

    it('auf dem Handy bleibt vom primären Button nur das Icon', () => {
      render(<FinanzenClientWrapper {...defaultProps} />);

      expect(screen.getByRole('button', { name: 'Transaktion hinzufügen' })).toHaveClass('max-sm:size-10', 'max-sm:px-0');
    });

    it('zeigt die Auswahl-Pille mit den Massenaktionen, sobald Zeilen gewählt sind', async () => {
      const user = userEvent.setup();
      render(<FinanzenClientWrapper {...defaultProps} />);

      expect(screen.queryByRole('toolbar', { name: 'Aktionen für die Auswahl' })).not.toBeInTheDocument();
      await user.click(await screen.findByRole('button', { name: 'Select first' }));

      const pill = screen.getByRole('toolbar', { name: 'Aktionen für die Auswahl' });
      expect(pill).toHaveTextContent('1 Transaktion ausgewählt');
      ['Wohnung zuweisen', 'Typ ändern', 'Exportieren', 'Löschen'].forEach((name) =>
        expect(within(pill).getByRole('button', { name: (accessibleName) => accessibleName.includes(name) })).toBeInTheDocument()
      );
    });
  });

  describe('Auswahl und Filter', () => {
    it('nimmt Buchungen aus der Auswahl, die nach einer Suche nicht mehr geladen sind (Massenaktionen nur auf Sichtbares)', async () => {
      const user = userEvent.setup();
      render(<FinanzenClientWrapper {...defaultProps} />);

      await user.click(await screen.findByRole('button', { name: 'Select first' })); // "Rent Income"
      expect(screen.getByRole('toolbar', { name: 'Aktionen für die Auswahl' })).toHaveTextContent('1 Transaktion ausgewählt');

      // Der Server liefert zur Suche nur noch die zweite Buchung
      const defaultFetch = mockFetch.getMockImplementation()!;
      mockFetch.mockImplementation((url: string | Request | URL) => {
        const urlString = String(url);
        if (urlString.startsWith('/api/finanzen?') && urlString.includes('searchQuery=')) {
          return Promise.resolve({
            ok: true,
            json: () => Promise.resolve([mockFinances[1]]),
            headers: { get: (header: string) => (header === 'X-Total-Count' ? '1' : null) },
          } as unknown as Response);
        }
        return defaultFetch(url);
      });
      await user.click(screen.getByRole('button', { name: 'Suchen' }));
      await user.type(screen.getByTestId('search-input'), 'Wasser');

      await waitFor(() => {
        expect(screen.queryByRole('toolbar', { name: 'Aktionen für die Auswahl' })).not.toBeInTheDocument();
      });
    });
  });

  describe('Ansichten', () => {
    it('Diagramme ersetzt die Tabelle durch die Auswertung ohne Tabellen-Werkzeuge', async () => {
      const user = userEvent.setup();
      render(<FinanzenClientWrapper {...defaultProps} />);

      await user.click(screen.getByRole('button', { name: 'Diagramme' }));

      expect(await screen.findByTestId('finance-visualization')).toBeInTheDocument();
      expect(screen.queryByTestId('finance-table')).not.toBeInTheDocument();
      expect(screen.getByRole('banner')).toHaveTextContent('Diagramme');
      expect(screen.queryByRole('button', { name: 'Filter' })).not.toBeInTheDocument();
      // Die Jahreskennzahlen gehören zu den Diagrammen, die Filter-Summen zur Tabelle
      expect(screen.getByText('Ø pro Monat')).toBeInTheDocument();
      expect(screen.queryByText('Gefiltert')).not.toBeInTheDocument();
    });

    it('Übersicht zeigt die Kennzahlen der Transaktionen in der Rail statt als Karten', async () => {
      const user = userEvent.setup();
      render(<FinanzenClientWrapper {...defaultProps} />);

      await user.click(screen.getByRole('button', { name: 'Übersicht' }));

      const rail = screen.getByText('Kennzahlen').closest('section') as HTMLElement;
      expect(within(rail).getByText('Netto-Cashflow').parentElement).toHaveTextContent(/800\s€/);
      expect(within(rail).getByText('Ø pro Buchung')).toBeInTheDocument();
      expect(screen.getByText('Flow-Quote')).toBeInTheDocument();
      expect(screen.queryByText('Ø pro Transaktion')).not.toBeInTheDocument();
    });
  });

  describe('Daten', () => {
    it('entfernt doppelte Transaktionen', async () => {
      render(<FinanzenClientWrapper {...defaultProps} finances={[...mockFinances, mockFinances[0]]} />);

      expect(await screen.findByTestId('rows-count')).toHaveTextContent('2');
    });

    it('rendert auch ohne Transaktionen', async () => {
      render(<FinanzenClientWrapper {...defaultProps} finances={[]} />);

      expect(await screen.findByTestId('rows-count')).toHaveTextContent('0');
    });

    it('meldet Fehler beim Laden der gefilterten Summen in der Konsole', async () => {
      mockRpc.mockImplementationOnce(() => Promise.resolve({
        data: null,
        error: { message: 'Balance API Error' }
      } as any));
      const consoleSpy = jest.spyOn(console, 'error').mockImplementation(() => { });

      render(<FinanzenClientWrapper {...defaultProps} />);

      await waitFor(() => {
        expect(consoleSpy).toHaveBeenCalledWith('Failed to fetch balance:', expect.any(Error));
      });
      consoleSpy.mockRestore();
    });
  });
});
