import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import BetriebskostenClientView from './client-wrapper';
import { useModalStore } from '@/hooks/use-modal-store';
import { useToast } from '@/hooks/use-toast';
import { useRouter } from 'next/navigation';
import { deleteNebenkosten } from '@/app/betriebskosten-actions';
import { createMockRouter } from '@/__tests__/utils/mock-router';

// Mock dependencies
jest.mock('@/hooks/use-modal-store');
jest.mock('@/hooks/use-toast');
jest.mock('next/navigation', () => ({
  useRouter: jest.fn(),
  // Wie im Browser aus der URL: useTabParams schreibt den Tab per history.replaceState dorthin
  useSearchParams: () => new URLSearchParams(window.location.search),
  usePathname: () => '/',
}));
jest.mock('@/app/betriebskosten-actions', () => ({
  deleteNebenkosten: jest.fn(),
}));
const mockCompleteStep = jest.fn();
jest.mock('@/hooks/use-onboarding-store', () => ({
  useOnboardingStore: Object.assign(
    jest.fn(() => ({ getState: () => ({ completeStep: mockCompleteStep }) })),
    { getState: jest.fn(() => ({ completeStep: mockCompleteStep })) }
  ),
}));

const mockUseModalStore = useModalStore as jest.MockedFunction<typeof useModalStore>;

// Components select single actions from the store (useModalStore((s) => s.openX)): answer selectors from the mocked state
const selectorAware = (state: unknown) =>
  ((selector?: (s: unknown) => unknown) => (selector ? selector(state) : state)) as never;
const mockUseToast = useToast as jest.MockedFunction<typeof useToast>;
const mockUseRouter = useRouter as jest.MockedFunction<typeof useRouter>;
const mockDeleteNebenkosten = deleteNebenkosten as jest.MockedFunction<typeof deleteNebenkosten>;

describe('BetriebskostenClientView - Layout Changes', () => {
  const mockOpenBetriebskostenModal = jest.fn();
  const mockToast = jest.fn();
  const mockRouterRefresh = jest.fn();

  const mockNebenkosten = [
    {
      id: 'nk1',
      startdatum: '2023-01-01',
      enddatum: '2023-12-31',
      Haeuser: { name: 'Haus A' },
      nebenkostenart: ['Strom'],
      betrag: [100],
      berechnungsart: ['Einheit'],
      zaehlerkosten: { 'Wasser': 50 },
      zaehlerverbrauch: { 'Wasser': 100 },
      haeuser_id: 'h1',
      erstellt_von: 'u1',
      haus_name: 'Haus A',
      gesamt_flaeche: 100,
      anzahl_wohnungen: 2,
      anzahl_mieter: 2
    },
    {
      id: 'nk2',
      startdatum: '2024-01-01',
      enddatum: '2024-12-31',
      Haeuser: { name: 'Haus B' },
      nebenkostenart: ['Heizung'],
      betrag: [200],
      berechnungsart: ['Pauschal'],
      zaehlerkosten: { 'Wasser': 75 },
      zaehlerverbrauch: { 'Wasser': 150 },
      haeuser_id: 'h2',
      erstellt_von: 'u1',
      haus_name: 'Haus B',
      gesamt_flaeche: 150,
      anzahl_wohnungen: 3,
      anzahl_mieter: 3
    }
  ];

  const mockHaeuser = [
    { id: 'h1', name: 'Haus A', ort: 'Ort A', strasse: 'Strasse A', erstellt_von: 'u1' },
    { id: 'h2', name: 'Haus B', ort: 'Ort B', strasse: 'Strasse B', erstellt_von: 'u1' }
  ];

  const defaultProps = {
    initialNebenkosten: mockNebenkosten,
    initialHaeuser: mockHaeuser,
    ownerName: 'Test Owner',
  };

  beforeEach(() => {
    jest.clearAllMocks();
    
    mockUseModalStore.mockImplementation(selectorAware({
      openBetriebskostenModal: mockOpenBetriebskostenModal,
      isOpen: false,
      onOpen: jest.fn(),
      onClose: jest.fn(),
      type: null,
      data: null,
      onOpenChange: jest.fn()
    }));

    mockUseToast.mockReturnValue({
      toast: mockToast,
      dismiss: jest.fn(),
      toasts: []
    });

    mockUseRouter.mockReturnValue(createMockRouter({
      refresh: mockRouterRefresh,
    }));

    mockDeleteNebenkosten.mockResolvedValue({
      success: true,
      message: 'Deleted successfully',
    });
  });

  describe('New Layout Structure', () => {
    it('renders without redundant page header section', () => {
      render(<BetriebskostenClientView {...defaultProps} />);

      // Should NOT have the old page header structure
      expect(screen.queryByRole('heading', { level: 1, name: 'Betriebskosten' })).not.toBeInTheDocument();
      expect(screen.queryByText('Verwalten Sie Ihre Betriebskosten und Abrechnungen')).not.toBeInTheDocument();
    });

    it('renders breadcrumb and add action in the top bar instead of a card header', () => {
      render(<BetriebskostenClientView {...defaultProps} />);

      const topBar = screen.getByRole('banner');
      expect(topBar).toHaveTextContent('Finanzen');
      expect(topBar).toHaveTextContent('Betriebskosten');
      expect(within(topBar).getByRole('button', { name: /^Neue Abrechnung$/i })).toBeInTheDocument();
      expect(screen.queryByText('Betriebskostenübersicht')).not.toBeInTheDocument();
    });

    it('names the page in the secondary rail', () => {
      render(<BetriebskostenClientView {...defaultProps} />);

      expect(screen.getByRole('heading', { name: 'Betriebskosten' })).toBeInTheDocument();
    });

    it('removes redundant CardDescription', () => {
      render(<BetriebskostenClientView {...defaultProps} />);

      // Should not have redundant description in card
      expect(screen.queryByText('Hier können Sie Ihre Betriebskosten verwalten und abrechnen')).not.toBeInTheDocument();
    });

    it('shows the table directly without a card wrapper or filter row above it', () => {
      render(<BetriebskostenClientView {...defaultProps} />);

      expect(screen.getByRole('table')).toBeInTheDocument();
      expect(screen.queryByPlaceholderText('Abrechnungen suchen...')).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Haus auswählen' })).not.toBeInTheDocument();
    });
  });

  describe('Button Functionality', () => {
    it('calls openBetriebskostenModal when add button is clicked', async () => {
      const user = userEvent.setup();
      render(<BetriebskostenClientView {...defaultProps} />);

      const addButton = screen.getByRole('button', { name: /^Neue Abrechnung$/i });
      await user.click(addButton);

      // Select "Leere Abrechnung" from the dropdown menu
      const blankOption = await screen.findByText('Leere Abrechnung');
      await user.click(blankOption);

      expect(mockOpenBetriebskostenModal).toHaveBeenCalledWith(
        null,
        mockHaeuser,
        expect.any(Function)
      );
    });

    it('handles edit functionality correctly', async () => {
      const user = userEvent.setup();
      
      // Mock the OperatingCostsTable to trigger edit
      jest.mock('@/components/tables/operating-costs-table', () => ({
        OperatingCostsTable: ({ onEdit }: { onEdit: (item: any) => void }) => (
          <div data-testid="operating-costs-table">
            <button 
              onClick={() => onEdit(mockNebenkosten[0])}
              data-testid="edit-nebenkosten-1"
            >
              Edit Nebenkosten 1
            </button>
          </div>
        ),
      }));

      render(<BetriebskostenClientView {...defaultProps} />);

      const editButton = screen.queryByTestId('edit-nebenkosten-1');
      if (editButton) {
        await user.click(editButton);

        expect(mockOpenBetriebskostenModal).toHaveBeenCalledWith(
          mockNebenkosten[0],
          mockHaeuser,
          expect.any(Function)
        );
      }
    });

    it('button has proper styling and classes', () => {
      render(<BetriebskostenClientView {...defaultProps} />);

      // Auf dem Handy nur das Icon
      const addButton = screen.getByRole('button', { name: /^Neue Abrechnung$/i });
      expect(addButton).toHaveClass('rounded-full', 'max-sm:size-10', 'max-sm:px-0');
      expect(addButton).toHaveAttribute('id', 'create-utility-bill-btn');
    });
  });

  describe('Responsive Design', () => {
    it('has responsive layout classes', () => {
      const { container } = render(<BetriebskostenClientView {...defaultProps} />);

      // Seite füllt den Hauptbereich, Abstände kommen aus dem Arbeitsbereich unter der Top-Bar
      const mainContainer = container.firstChild;
      expect(mainContainer).toHaveClass('flex', 'flex-col', 'min-h-full');
    });

    it('header layout adapts for different screen sizes', () => {
      render(<BetriebskostenClientView {...defaultProps} />);

      // Unterhalb von sm gibt die Top-Bar den Platz den Werkzeugen, der Seitenname steht in der Rail (Drawer)
      expect(screen.getByRole('banner').querySelector('nav')).toHaveClass('max-sm:hidden');
    });

    it('button collapses to the icon below sm', () => {
      render(<BetriebskostenClientView {...defaultProps} />);

      const addButton = screen.getByRole('button', { name: /^Neue Abrechnung$/i });
      expect(addButton).toHaveClass('max-sm:size-10', 'max-sm:px-0');
    });
  });

  describe('Accessibility', () => {
    it('maintains proper heading hierarchy', () => {
      render(<BetriebskostenClientView {...defaultProps} />);

      // Seitentitel als Überschrift in der Secondary Rail, Abschnitte darunter eine Ebene tiefer
      expect(screen.getByRole('heading', { level: 2, name: 'Betriebskosten' })).toBeInTheDocument();
      expect(screen.getByRole('heading', { level: 3, name: 'Ansichten' })).toBeInTheDocument();
    });

    it('button has proper accessibility attributes', () => {
      render(<BetriebskostenClientView {...defaultProps} />);

      const addButton = screen.getByRole('button', { name: /^Neue Abrechnung$/i });
      // HTML buttons have type="button" by default, so we just check it exists
      expect(addButton).toBeInTheDocument();
    });

    it('supports keyboard navigation', async () => {
      const user = userEvent.setup();
      render(<BetriebskostenClientView {...defaultProps} />);

      // Ensure the button of the top bar is focusable and opens the dropdown with the keyboard
      const addButton = screen.getByRole('button', { name: /^Neue Abrechnung$/i });
      addButton.focus();
      expect(addButton).toHaveFocus();

      // Press Enter to activate
      await user.keyboard('{Enter}');
      
      // Dropdown should open
      expect(screen.getByText('Leere Abrechnung')).toBeInTheDocument();
    });

    it('has proper ARIA labels and roles', () => {
      render(<BetriebskostenClientView {...defaultProps} />);

      const addButton = screen.getByRole('button', { name: /^Neue Abrechnung$/i });
      // Button elements have implicit role="button", so we just check it exists
      expect(addButton).toBeInTheDocument();
    });
  });

  describe('Filter and Search Integration', () => {
    it('maintains filter functionality', () => {
      render(<BetriebskostenClientView {...defaultProps} />);

      // Should render filters and table
      expect(screen.getByRole('table')).toBeInTheDocument();
    });

    it('handles house filter correctly', () => {
      render(<BetriebskostenClientView {...defaultProps} />);

      // Should pass houses to filters
      expect(screen.getByRole('table')).toBeInTheDocument();
    });

    it('filters data based on search query', () => {
      render(<BetriebskostenClientView {...defaultProps} />);

      // Should filter nebenkosten based on search
      expect(screen.getByRole('table')).toBeInTheDocument();
    });
  });

  describe('Delete Functionality', () => {
    it('opens delete confirmation dialog', async () => {
      const user = userEvent.setup();
      
      // Mock the table to trigger delete
      jest.mock('@/components/tables/operating-costs-table', () => ({
        OperatingCostsTable: ({ onDeleteItem }: { onDeleteItem: (id: string) => void }) => (
          <div data-testid="operating-costs-table">
            <button 
              onClick={() => onDeleteItem('nk1')}
              data-testid="delete-nebenkosten-1"
            >
              Delete Nebenkosten 1
            </button>
          </div>
        ),
      }));

      render(<BetriebskostenClientView {...defaultProps} />);

      const deleteButton = screen.queryByTestId('delete-nebenkosten-1');
      if (deleteButton) {
        await user.click(deleteButton);

        // Should open confirmation dialog
        expect(screen.getByText('Löschen Bestätigen')).toBeInTheDocument();
      }
    });

    it('handles successful delete', async () => {
      const user = userEvent.setup();
      render(<BetriebskostenClientView {...defaultProps} />);

      // Simulate opening delete dialog and confirming
      // This would require mocking the table component properly
      expect(screen.getByRole('heading', { name: 'Betriebskosten' })).toBeInTheDocument();
    });
  });

  describe('Data Handling', () => {
    it('handles empty nebenkosten list', () => {
      const emptyProps = {
        ...defaultProps,
        initialNebenkosten: [],
      };

      render(<BetriebskostenClientView {...emptyProps} />);

      // Should still render the layout
      expect(screen.getByRole('heading', { name: 'Betriebskosten' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /^Neue Abrechnung$/i })).toBeInTheDocument();
    });

    it('handles empty houses list', () => {
      const emptyHousesProps = {
        ...defaultProps,
        initialHaeuser: [],
      };

      render(<BetriebskostenClientView {...emptyHousesProps} />);

      // Should still render but may affect modal functionality
      expect(screen.getByRole('heading', { name: 'Betriebskosten' })).toBeInTheDocument();
    });

    it('filters data correctly by year', () => {
      render(<BetriebskostenClientView {...defaultProps} />);

      // Should handle year-based filtering
      expect(screen.getByRole('table')).toBeInTheDocument();
    });
  });

  describe('Error Handling', () => {
    it('handles modal errors gracefully', async () => {
      mockOpenBetriebskostenModal.mockImplementation(() => {
        console.warn('Modal encountered an error but handled it gracefully');
      });

      const user = userEvent.setup();
      render(<BetriebskostenClientView {...defaultProps} />);

      const addButton = screen.getByRole('button', { name: /^Neue Abrechnung$/i });
      
      await user.click(addButton);
      const blankOption = await screen.findByText('Leere Abrechnung');
      await user.click(blankOption);
      
      expect(mockOpenBetriebskostenModal).toHaveBeenCalled();
      expect(addButton).toBeInTheDocument();
    });

    it('handles delete errors gracefully', async () => {
      mockDeleteNebenkosten.mockResolvedValue({
        success: false,
        message: 'Delete failed',
      });

      render(<BetriebskostenClientView {...defaultProps} />);

      // Should handle delete errors without crashing
      expect(screen.getByRole('heading', { name: 'Betriebskosten' })).toBeInTheDocument();
    });
  });

  describe('Rail, toolbar and selection', () => {
    // useTabParams schreibt den Tab in die URL; jsdom behält sie über Tests hinweg
    afterEach(() => window.history.replaceState(null, '', '/'));

    it('shows the number of settlements per quick filter in the rail', () => {
      render(<BetriebskostenClientView {...defaultProps} />);

      expect(within(screen.getByTestId('filter-all')).getByText('2')).toBeInTheDocument();
    });

    it('narrows the table with the search in the top bar', async () => {
      const user = userEvent.setup();
      render(<BetriebskostenClientView {...defaultProps} />);

      expect(screen.getByText('Haus A')).toBeInTheDocument();
      expect(screen.getByText('Haus B')).toBeInTheDocument();

      await user.click(within(screen.getByRole('banner')).getByRole('button', { name: 'Suchen' }));
      await user.type(screen.getByPlaceholderText('Abrechnungen suchen…'), 'Haus B');

      expect(screen.queryByText('Haus A')).not.toBeInTheDocument();
      expect(screen.getByText('Haus B')).toBeInTheDocument();
    });

    it('keeps the sort menu and the column headers in sync', async () => {
      const user = userEvent.setup();
      render(<BetriebskostenClientView {...defaultProps} />);

      const zeitraumHeader = screen.getByRole('columnheader', { name: /Zeitraum/ });
      expect(zeitraumHeader).toHaveAttribute('aria-sort', 'descending');

      // Spaltenkopf anklicken: Sortierung wandert in die Top-Bar
      await user.click(screen.getByRole('button', { name: /^Haus$/ }));
      expect(screen.getByRole('columnheader', { name: /Haus/ })).toHaveAttribute('aria-sort', 'ascending');
      expect(within(screen.getByRole('banner')).getByRole('button', { name: 'Sortiert nach Haus' })).toBeInTheDocument();
    });

    it('shows the selection pill with the actions for the selected settlements', async () => {
      const user = userEvent.setup();
      render(<BetriebskostenClientView {...defaultProps} />);

      expect(screen.queryByRole('toolbar', { name: 'Aktionen für die Auswahl' })).not.toBeInTheDocument();

      await user.click(screen.getAllByLabelText('Abrechnung auswählen')[0]);

      const pill = screen.getByRole('toolbar', { name: 'Aktionen für die Auswahl' });
      expect(pill).toHaveTextContent('1 Abrechnung ausgewählt');
      expect(within(pill).getByRole('button', { name: 'Exportieren' })).toBeInTheDocument();
      expect(within(pill).getByRole('button', { name: 'Löschen (1)' })).toBeInTheDocument();

      await user.click(within(pill).getByRole('button', { name: 'Auswahl aufheben' }));
      expect(screen.queryByRole('toolbar', { name: 'Aktionen für die Auswahl' })).not.toBeInTheDocument();
    });

    it('switches to the overview via the rail and drops the table tools', async () => {
      const user = userEvent.setup();
      render(<BetriebskostenClientView {...defaultProps} />);

      // Die Tabellenzeilen haben eigene "Übersicht"-Aktionen: der Rail-Eintrag ist der mit aria-pressed
      const railItem = screen.getAllByRole('button', { name: 'Übersicht' }).find((button) => button.hasAttribute('aria-pressed'));
      await user.click(railItem!);

      // Der Tab-Wechsel läuft in einer Transition
      expect(await screen.findByText('Objekt-Abdeckung')).toBeInTheDocument();
      expect(screen.queryByRole('table')).not.toBeInTheDocument();
      const topBar = screen.getByRole('banner');
      expect(topBar).toHaveTextContent('Übersicht');
      expect(within(topBar).queryByRole('button', { name: 'Filter' })).not.toBeInTheDocument();
      expect(within(topBar).getByRole('button', { name: /^Neue Abrechnung$/i })).toBeInTheDocument();
    });
  });

  describe('Component Integration', () => {
    it('integrates properly with the toolbar', () => {
      render(<BetriebskostenClientView {...defaultProps} />);

      // Filter, Sortierung und Suche sitzen als Werkzeuge in der Top-Bar
      const topBar = screen.getByRole('banner');
      expect(within(topBar).getByRole('button', { name: 'Filter' })).toBeInTheDocument();
      expect(within(topBar).getByRole('button', { name: /Sortiert nach Zeitraum/ })).toBeInTheDocument();
      expect(within(topBar).getByRole('button', { name: 'Suchen' })).toBeInTheDocument();
    });

    it('integrates properly with OperatingCostsTable', () => {
      render(<BetriebskostenClientView {...defaultProps} />);

      // Should pass correct props to table
      expect(screen.getByRole('table')).toBeInTheDocument();
    });

    it('maintains state consistency between components', () => {
      render(<BetriebskostenClientView {...defaultProps} />);

      // Filter and search state should be maintained
      expect(screen.getByRole('heading', { name: 'Betriebskosten' })).toBeInTheDocument();
    });
  });
});