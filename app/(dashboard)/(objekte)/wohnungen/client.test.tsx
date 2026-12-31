import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import WohnungenClientView from './client';
import { useModalStore } from '@/hooks/use-modal-store';
import type { Wohnung } from '@/types/Wohnung';
import { createObjekteUebersicht, renderInObjekteRahmen } from '@/__tests__/utils/objekte-rahmen';

// Mock dependencies
jest.mock('@/hooks/use-modal-store');
const mockCompleteStep = jest.fn();
jest.mock('@/hooks/use-onboarding-store', () => ({
  useOnboardingStore: Object.assign(
    jest.fn(() => ({ getState: () => ({ completeStep: mockCompleteStep }) })),
    { getState: jest.fn(() => ({ completeStep: mockCompleteStep })) }
  ),
}));
jest.mock('@/utils/supabase/client', () => ({
  createClient: jest.fn(() => ({
    from: jest.fn(() => ({
      select: jest.fn(() => ({
        eq: jest.fn(() => ({
          single: jest.fn(() => Promise.resolve({
            data: {
              id: '1',
              name: 'Test Apartment',
              Haeuser: { name: 'Test House' }
            },
            error: null
          }))
        }))
      }))
    }))
  }))
}));

// Der echte Hook liest die URL über den (hier statischen) useSearchParams-Mock und würde den Tab sofort zurücksetzen
jest.mock('@/hooks/use-tab-params', () => {
  const { useState } = jest.requireActual('react');
  return { useTabParams: (defaultValue: string) => useState(defaultValue) };
});

// Mock fetch globally
global.fetch = jest.fn();

const mockUseModalStore = useModalStore as jest.MockedFunction<typeof useModalStore>;

// Components select single actions from the store (useModalStore((s) => s.openX)): answer selectors from the mocked state
const selectorAware = (state: unknown) =>
  ((selector?: (s: unknown) => unknown) => (selector ? selector(state) : state)) as never;

describe('WohnungenClientView - Layout Changes', () => {
  const mockOpenWohnungModal = jest.fn();
  const mockFetch = global.fetch as jest.MockedFunction<typeof fetch>;

  const defaultProps = {
    initialWohnungenData: [] as Wohnung[],
    housesData: [{ id: '1', name: 'Test House' }],
    serverApartmentCount: 0,
    serverApartmentLimit: 10,
    serverUserIsEligibleToAdd: true,
    serverLimitReason: 'none' as const,
  };

  const mockWohnungen: Wohnung[] = [
    {
      id: '1',
      name: 'Apartment A',
      groesse: 50,
      miete: 800,
      status: 'frei',
      Haeuser: { name: 'House 1' },
      haus_id: 'h1'
    },
    {
      id: '2',
      name: 'Apartment B',
      groesse: 75,
      miete: 1200,
      status: 'vermietet',
      Haeuser: { name: 'House 2' },
      haus_id: 'h2'
    }
  ];

  // Rail und feste Top-Bar gehören zum Layout (objekte): Tests mit Rail rendern die Seite im echten Rahmen.
  // Die Kennzahlen der Rail kommen aus den Serverdaten des Rahmens, die Filter-Zähler aus den Daten der Seite.
  const rahmenDaten = createObjekteUebersicht({
    haeuser: 2,
    wohnungen: 2,
    freieWohnungen: 1,
    mieteProQm: 16.67,
    wohnungFilter: { all: 2, free: 1, rented: 1 },
  });
  const renderMitRahmen = (page: React.ReactElement) =>
    renderInObjekteRahmen(page, { pathname: '/wohnungen', daten: rahmenDaten });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  beforeEach(() => {
    jest.clearAllMocks();
    mockUseModalStore.mockImplementation(selectorAware({
      openWohnungModal: mockOpenWohnungModal,
    } as any));
    
    mockFetch.mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(mockWohnungen),
    } as Response);
  });

  describe('New Layout Structure', () => {
    it('renders without the old card header and page title', () => {
      render(<WohnungenClientView {...defaultProps} />);

      expect(screen.queryByRole('heading', { level: 1, name: 'Wohnungen' })).not.toBeInTheDocument();
      expect(screen.queryByText('Wohnungsverwaltung')).not.toBeInTheDocument();
      expect(screen.queryByText('Verwalten Sie hier alle Ihre Wohnungen')).not.toBeInTheDocument();
    });

    it('shows breadcrumb and add button in the top bar', () => {
      render(<WohnungenClientView {...defaultProps} />);

      const bar = screen.getByRole('banner');
      expect(bar).toHaveTextContent('Objekte');
      expect(bar).toHaveTextContent('Wohnungen');
      expect(bar).toContainElement(screen.getByRole('button', { name: /Wohnung hinzufügen/i }));
    });

    it('keeps the onboarding id of the add button', () => {
      const { container } = render(<WohnungenClientView {...defaultProps} />);

      expect(container.querySelector('#create-unit-btn')).toBe(screen.getByRole('button', { name: /Wohnung hinzufügen/i }));
    });

    it('renders the table without a card wrapper', () => {
      const { container } = render(<WohnungenClientView {...defaultProps} />);

      expect(screen.getByRole('table')).toBeInTheDocument();
      expect(container.querySelector('[class*="rounded-[2rem]"]')).not.toBeInTheDocument();
    });
  });

  describe('Secondary Rail', () => {
    it('shows views, key figures and quick filters with counts', () => {
      renderMitRahmen(<WohnungenClientView {...defaultProps} initialWohnungenData={mockWohnungen} />);

      // Die Rail gehört dem Layout und trägt den Titel des Bereichs, nicht der einzelnen Liste
      expect(screen.getByRole('heading', { level: 2, name: 'Objekte' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Wohnungen' })).toHaveAttribute('aria-pressed', 'true');
      expect(screen.getByRole('button', { name: 'Übersicht' })).toHaveAttribute('aria-pressed', 'false');
      // Die Häuserliste ist von hier aus ein Link, kein Ansichtsschalter
      expect(screen.getByRole('link', { name: 'Häuser' })).toHaveAttribute('href', '/haeuser');

      ['Häuser gesamt', 'Wohnungen gesamt', 'Ø Miete pro m²'].forEach((label) =>
        expect(screen.getByText(label)).toBeInTheDocument(),
      );
      // "Freie Wohnungen" ist Kennzahl und Filter-Eintrag zugleich
      expect(screen.getAllByText('Freie Wohnungen')).toHaveLength(2);
      expect(screen.getByRole('meter', { name: 'Belegung' })).toHaveAttribute('aria-valuenow', '50');

      expect(screen.getByTestId('filter-all')).toHaveTextContent('Alle Wohnungen');
      expect(screen.getByTestId('filter-all')).toHaveTextContent('2');
      expect(screen.getByTestId('filter-free')).toHaveTextContent('1');
      expect(screen.getByTestId('filter-rented')).toHaveTextContent('1');
    });

    it('takes the key figures from the server data of the frame and no longer has the "Kennzahlen" section', () => {
      renderMitRahmen(<WohnungenClientView {...defaultProps} initialWohnungenData={mockWohnungen} />);

      expect(screen.getByText('Wohnungen gesamt').parentElement).toHaveTextContent('2');
      // Die Kennzahl steht vor dem gleichnamigen Filter-Eintrag
      expect(screen.getAllByText('Freie Wohnungen')[0].parentElement).toHaveTextContent('1');
      expect(screen.getByText('Ø Miete pro m²').parentElement).toHaveTextContent('16,67 €');

      // Die gestapelten Kennzahlen der alten Wohnungen-Rail gibt es nicht mehr
      expect(screen.queryByText('Kennzahlen')).not.toBeInTheDocument();
      expect(screen.queryByText('Frei / Vermietet')).not.toBeInTheDocument();
      expect(screen.queryByText('Ø Miete')).not.toBeInTheDocument();
      expect(screen.queryByText('Ø Preis pro m²')).not.toBeInTheDocument();
    });

    it('filters the table by the quick filters', async () => {
      const user = userEvent.setup();
      renderMitRahmen(<WohnungenClientView {...defaultProps} initialWohnungenData={mockWohnungen} />);

      await user.click(screen.getByTestId('filter-free'));
      expect(screen.getByText('Apartment A')).toBeInTheDocument();
      expect(screen.queryByText('Apartment B')).not.toBeInTheDocument();

      await user.click(screen.getByTestId('filter-rented'));
      expect(screen.queryByText('Apartment A')).not.toBeInTheDocument();
      expect(screen.getByText('Apartment B')).toBeInTheDocument();

      await user.click(screen.getByTestId('filter-all'));
      expect(screen.getByText('Apartment A')).toBeInTheDocument();
      expect(screen.getByText('Apartment B')).toBeInTheDocument();
    });

    it('switches to the overview and back', async () => {
      const user = userEvent.setup();
      renderMitRahmen(<WohnungenClientView {...defaultProps} initialWohnungenData={mockWohnungen} />);

      await user.click(screen.getByRole('button', { name: 'Übersicht' }));
      expect(screen.getByRole('banner')).toHaveTextContent('Übersicht');
      expect(screen.getByText('Leerstandsquote')).toBeInTheDocument();
      expect(screen.queryByRole('table')).not.toBeInTheDocument();
      // Quick filters belong to the list view only
      expect(screen.queryByTestId('filter-free')).not.toBeInTheDocument();
      // The add button stays available
      expect(screen.getByRole('button', { name: /Wohnung hinzufügen/i })).toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: 'Wohnungen' }));
      expect(screen.getByRole('table')).toBeInTheDocument();
    });
  });

  describe('Top bar tools', () => {
    const twoHouses = [{ id: 'h1', name: 'House 1' }, { id: 'h2', name: 'House 2' }];

    it('filters by house', async () => {
      const user = userEvent.setup();
      render(<WohnungenClientView {...defaultProps} housesData={twoHouses} initialWohnungenData={mockWohnungen} />);

      await user.click(screen.getByRole('button', { name: 'Filter' }));
      await user.click(await screen.findByRole('menuitemcheckbox', { name: /House 2/ }));

      expect(screen.queryByText('Apartment A')).not.toBeInTheDocument();
      expect(screen.getByText('Apartment B')).toBeInTheDocument();
    });

    it('sorts by the sort menu and keeps the column headers in sync', async () => {
      const user = userEvent.setup();
      render(<WohnungenClientView {...defaultProps} initialWohnungenData={mockWohnungen} />);

      await user.click(screen.getByRole('button', { name: /Sortiert nach Name/ }));
      await user.click(await screen.findByRole('menuitemradio', { name: 'Absteigend' }));

      const rows = screen.getAllByRole('row');
      expect(rows[1]).toHaveTextContent('Apartment B');
      expect(rows[2]).toHaveTextContent('Apartment A');
      expect(screen.getByRole('columnheader', { name: 'Wohnung' })).toHaveAttribute('aria-sort', 'descending');
    });

    it('sorts via a column header and shows it in the sort menu', async () => {
      const user = userEvent.setup();
      render(<WohnungenClientView {...defaultProps} initialWohnungenData={mockWohnungen} />);

      await user.click(screen.getByRole('button', { name: /^Miete/ }));
      expect(screen.getByRole('button', { name: 'Sortiert nach Miete' })).toBeInTheDocument();
    });

    it('searches via the expanding search field', async () => {
      const user = userEvent.setup();
      render(<WohnungenClientView {...defaultProps} initialWohnungenData={mockWohnungen} />);

      await user.click(screen.getByRole('button', { name: 'Suchen' }));
      await user.type(screen.getByTestId('search-input'), 'Apartment B');

      expect(screen.queryByText('Apartment A')).not.toBeInTheDocument();
      expect(screen.getByText('Apartment B')).toBeInTheDocument();
    });
  });

  describe('Selection pill', () => {
    it('shows assign, export and delete for the selection and opens the assign dialog', async () => {
      const user = userEvent.setup();
      render(<WohnungenClientView {...defaultProps} initialWohnungenData={mockWohnungen} />);

      expect(screen.queryByRole('button', { name: /^Löschen/ })).not.toBeInTheDocument();

      await user.click(screen.getByRole('checkbox', { name: 'Wohnung Apartment A auswählen' }));

      expect(screen.getByRole('toolbar', { name: 'Aktionen für die Auswahl' })).toHaveTextContent('1 Wohnung ausgewählt');
      expect(screen.getByRole('button', { name: 'Exportieren' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Löschen (1)' })).toBeEnabled();

      await user.click(screen.getByRole('button', { name: 'Haus zuweisen' }));
      expect(await screen.findByRole('dialog')).toHaveTextContent('Haus zuweisen');
    });

    it('disables delete without permission', async () => {
      const user = userEvent.setup();
      render(<WohnungenClientView {...defaultProps} initialWohnungenData={mockWohnungen} canDelete={false} />);

      await user.click(screen.getByRole('checkbox', { name: 'Wohnung Apartment A auswählen' }));

      expect(screen.getByRole('button', { name: 'Löschen (1)' })).toBeDisabled();
    });
  });

  describe('Button Functionality', () => {
    it('calls openWohnungModal when add button is clicked', async () => {
      const user = userEvent.setup();
      render(<WohnungenClientView {...defaultProps} />);

      const addButton = screen.getByRole('button', { name: /Wohnung hinzufügen/i });
      await user.click(addButton);

      expect(mockOpenWohnungModal).toHaveBeenCalledWith(
        undefined,
        defaultProps.housesData,
        expect.any(Function),
        defaultProps.serverApartmentCount,
        defaultProps.serverApartmentLimit,
        defaultProps.serverUserIsEligibleToAdd
      );
    });

    it('handles button disabled state correctly', () => {
      const disabledProps = {
        ...defaultProps,
        serverUserIsEligibleToAdd: false,
      };

      render(<WohnungenClientView {...disabledProps} />);

      const addButton = screen.getByRole('button', { name: /Wohnung hinzufügen/i });
      expect(addButton).toBeDisabled();
    });

    it('explains why the button is disabled in a tooltip', async () => {
      const user = userEvent.setup();
      render(<WohnungenClientView {...defaultProps} serverApartmentCount={10} serverApartmentLimit={10} serverLimitReason="trial" />);

      const addButton = screen.getByRole('button', { name: /Wohnung hinzufügen/i });
      expect(addButton).toBeDisabled();

      // Disabled buttons fire no pointer events: the tooltip hangs on the wrapper
      await user.hover(addButton.parentElement as HTMLElement);
      expect(await screen.findByRole('tooltip')).toHaveTextContent('Maximale Anzahl an Wohnungen (10) für Ihre Testphase erreicht.');
    });

    it('disables the button without permission to create', async () => {
      const user = userEvent.setup();
      render(<WohnungenClientView {...defaultProps} canCreate={false} />);

      const addButton = screen.getByRole('button', { name: /Wohnung hinzufügen/i });
      expect(addButton).toBeDisabled();

      await user.hover(addButton.parentElement as HTMLElement);
      expect(await screen.findByRole('tooltip')).toHaveTextContent('Keine Berechtigung zum Erstellen');
    });

    it('handles subscription limit correctly', () => {
      const limitProps = {
        ...defaultProps,
        serverApartmentCount: 10,
        serverApartmentLimit: 10,
        serverLimitReason: 'subscription' as const,
      };

      render(<WohnungenClientView {...limitProps} />);

      const addButton = screen.getByRole('button', { name: /Wohnung hinzufügen/i });
      expect(addButton).toBeDisabled();
    });
  });

  describe('Responsive Design', () => {
    it('fills the work area instead of padding the page itself', () => {
      const { container } = render(<WohnungenClientView {...defaultProps} />);

      const mainContainer = container.firstChild;
      // flex-1 statt min-h-full: die Top-Bar teilt sich die Höhe mit dem Inhalt, sonst scrollt jede kurze Seite
      expect(mainContainer).toHaveClass('flex', 'flex-col', 'flex-1');
      expect(mainContainer).not.toHaveClass('min-h-full');
    });

    it('collapses the add button to its icon on narrow screens', () => {
      render(<WohnungenClientView {...defaultProps} />);

      const addButton = screen.getByRole('button', { name: /Wohnung hinzufügen/i });
      expect(addButton).toHaveClass('max-sm:size-10', 'max-sm:px-0');
    });
  });

  describe('Accessibility', () => {
    it('names the area in the secondary rail of the frame', () => {
      renderMitRahmen(<WohnungenClientView {...defaultProps} />);

      expect(screen.getByRole('heading', { level: 2, name: 'Objekte' })).toBeInTheDocument();
    });

    it('does not render a rail itself (it belongs to the layout)', () => {
      render(<WohnungenClientView {...defaultProps} />);

      expect(screen.queryByRole('heading', { level: 2 })).not.toBeInTheDocument();
      expect(screen.queryByText('Ansichten')).not.toBeInTheDocument();
    });

    it('button has proper accessibility attributes', () => {
      render(<WohnungenClientView {...defaultProps} />);

      const addButton = screen.getByRole('button', { name: /Wohnung hinzufügen/i });
      // Button should be accessible and have proper role
      expect(addButton).toBeInTheDocument();
    });

    it('supports keyboard navigation', async () => {
      const user = userEvent.setup();
      render(<WohnungenClientView {...defaultProps} />);

      const addButton = screen.getByRole('button', { name: /Wohnung hinzufügen/i });
      
      addButton.focus();
      expect(addButton).toHaveFocus();

      await user.keyboard('{Enter}');
      expect(mockOpenWohnungModal).toHaveBeenCalled();
    });

    it('has proper ARIA labels and roles', () => {
      render(<WohnungenClientView {...defaultProps} />);

      const addButton = screen.getByRole('button', { name: /Wohnung hinzufügen/i });
      // Button should have proper role (implicit from getByRole)
      expect(addButton).toBeInTheDocument();
    });
  });

  describe('Integration with Existing Functionality', () => {
    it('maintains filter and search functionality', () => {
      render(<WohnungenClientView {...defaultProps} initialWohnungenData={mockWohnungen} />);

      // Should still render filters and table
      expect(screen.getByRole('table')).toBeInTheDocument();
    });

    it('handles edit functionality correctly', async () => {
      const user = userEvent.setup();
      render(<WohnungenClientView {...defaultProps} initialWohnungenData={mockWohnungen} />);

      // Should be able to interact with table for editing
      const table = screen.getByRole('table');
      expect(table).toBeInTheDocument();
    });

    it('refreshes data correctly', async () => {
      render(<WohnungenClientView {...defaultProps} />);

      // The component should render without calling fetch initially
      // Fetch is only called when refreshTable is triggered
      expect(mockFetch).not.toHaveBeenCalled();
      
      // Component should render successfully
      expect(screen.getByRole('table')).toBeInTheDocument();
    });
  });

  describe('Error Handling', () => {
    it('handles fetch errors gracefully', async () => {
      mockFetch.mockRejectedValueOnce(new Error('Network error'));
      
      const consoleSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
      
      render(<WohnungenClientView {...defaultProps} />);

      // Component should render without errors even if fetch would fail
      expect(screen.getByRole('table')).toBeInTheDocument();
      
      // No fetch should be called on initial render
      expect(mockFetch).not.toHaveBeenCalled();

      consoleSpy.mockRestore();
    });

    it('handles modal errors gracefully', async () => {
      mockOpenWohnungModal.mockImplementation(() => {
        throw new Error('Modal error');
      });

      const consoleSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
      const user = userEvent.setup();
      render(<WohnungenClientView {...defaultProps} />);

      const addButton = screen.getByRole('button', { name: /Wohnung hinzufügen/i });
      
      // Should handle modal errors without crashing the component
      await user.click(addButton);
      
      // Error should be logged
      expect(consoleSpy).toHaveBeenCalledWith('Error opening wohnung modal:', expect.any(Error));
      
      // Component should still be functional
      expect(screen.getByRole('table')).toBeInTheDocument();
      
      consoleSpy.mockRestore();
    });
  });
});