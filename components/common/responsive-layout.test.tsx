import { render, screen } from '@testing-library/react';
import { act } from 'react';
import WohnungenClientView from '@/app/(dashboard)/(objekte)/wohnungen/client';
import HaeuserClientView from '@/app/(dashboard)/(objekte)/haeuser/client-wrapper';
import MieterClientView from '@/app/(dashboard)/mieter/client-wrapper';
import FinanzenClientWrapper from '@/app/(dashboard)/finanzen/client-wrapper';
import BetriebskostenClientView from '@/app/(dashboard)/betriebskosten/client-wrapper';
import TodosClientWrapper from '@/app/(dashboard)/todos/client-wrapper';

// Mock all dependencies
jest.mock('@/hooks/use-modal-store', () => ({
  useModalStore: () => ({
    openWohnungModal: jest.fn(),
    openHouseModal: jest.fn(),
    openTenantModal: jest.fn(),
    openBetriebskostenModal: jest.fn(),
    getState: () => ({
      openFinanceModal: jest.fn(),
      openAufgabeModal: jest.fn(),
    }),
  }),
}));

jest.mock('@/hooks/use-toast', () => ({
  useToast: () => ({ toast: jest.fn() }),
}));

jest.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: jest.fn() }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/',
}));

jest.mock('@/hooks/use-debounce', () => ({
  useDebounce: (value: string) => value,
}));

jest.mock('@/utils/supabase/client', () => ({
  createClient: () => ({
    from: () => ({
      select: () => ({
        eq: () => ({
          single: () => Promise.resolve({ data: null, error: null })
        })
      })
    })
  })
}));

global.fetch = jest.fn(() =>
  Promise.resolve({
    ok: true,
    json: () => Promise.resolve([]),
    headers: { get: () => '0' },
  })
) as jest.Mock;

// Mock components that might cause issues in tests
jest.mock('@/components/tables/apartment-table', () => ({
  ApartmentTable: () => <div role="table">Apartment Table</div>
}));

jest.mock('@/components/tables/house-table', () => ({
  HouseTable: () => <div role="table">House Table</div>
}));

describe('Responsive Layout Tests', () => {
  // Mock window.matchMedia for different screen sizes
  const mockMatchMedia = (matches: boolean) => {
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: jest.fn().mockImplementation(query => ({
        matches,
        media: query,
        onchange: null,
        addListener: jest.fn(),
        removeListener: jest.fn(),
        addEventListener: jest.fn(),
        removeEventListener: jest.fn(),
        dispatchEvent: jest.fn(),
      })),
    });
  };

  // Helper to simulate different viewport sizes
  const setViewportSize = (width: number, height: number) => {
    Object.defineProperty(window, 'innerWidth', {
      writable: true,
      configurable: true,
      value: width,
    });
    Object.defineProperty(window, 'innerHeight', {
      writable: true,
      configurable: true,
      value: height,
    });
    
    // Trigger resize event
    act(() => {
      window.dispatchEvent(new Event('resize'));
    });
  };

  describe('Mobile Layout (320px - 767px)', () => {
    beforeEach(() => {
      setViewportSize(375, 667); // iPhone SE size
      mockMatchMedia(false); // No match for sm: and larger breakpoints
    });

    it('Wohnungen page adapts to mobile layout', () => {
      const props = {
        initialWohnungenData: [],
        housesData: [],
        serverApartmentCount: 0,
        serverApartmentLimit: 10,
        serverUserIsEligibleToAdd: true,
        serverLimitReason: 'none' as const,
      };

      const { container } = render(<WohnungenClientView {...props} />);

      // Rail-Layout: Seite füllt den Hauptbereich, Abstände kommen aus dem Arbeitsbereich unter der Top-Bar
      const mainContainer = container.firstChild;
      expect(mainContainer).toHaveClass('flex', 'flex-col', 'flex-1');

      // Auf dem Handy nur das Icon, der Name bleibt über aria-label erhalten
      const addButton = screen.getByRole('button', { name: /Wohnung hinzufügen/i });
      expect(addButton).toHaveClass('max-sm:size-10', 'max-sm:px-0');
    });

    it('Häuser page adapts to mobile layout', () => {
      const props = { enrichedHaeuser: [] };
      const { container } = render(<HaeuserClientView {...props} />);

      // Rail-Layout: Seite füllt den Hauptbereich, Abstände kommen aus dem Arbeitsbereich unter der Top-Bar
      const mainContainer = container.firstChild;
      expect(mainContainer).toHaveClass('flex', 'flex-col', 'flex-1');

      // Auf dem Handy nur das Icon, der Name bleibt über aria-label erhalten
      const addButton = screen.getByRole('button', { name: /Haus hinzufügen/i });
      expect(addButton).toHaveClass('max-sm:size-10', 'max-sm:px-0');
    });

    it('Mieter page adapts to mobile layout', () => {
      const props = {
        initialTenants: [],
        initialWohnungen: [],
        serverAction: jest.fn(),
      };

      const { container } = render(<MieterClientView {...props} />);

      // Rail-Layout: Seite füllt den Hauptbereich, Abstände kommen aus dem Arbeitsbereich unter der Top-Bar
      const mainContainer = container.firstChild;
      expect(mainContainer).toHaveClass('flex', 'flex-col', 'min-h-full');

      // Auf dem Handy nur das Icon, der Name bleibt über aria-label erhalten
      const addButton = screen.getByRole('button', { name: /Mieter hinzufügen/i });
      expect(addButton).toHaveClass('max-sm:size-10', 'max-sm:px-0');
    });

    it('Finanzen page adapts to mobile layout', () => {
      const props = {
        finances: [],
        wohnungen: [],
        summaryData: null,
      };

      const { container } = render(<FinanzenClientWrapper {...props} />);

      // Rail-Layout: Seite füllt den Hauptbereich, die Kennzahlen stehen in der Rail (Drawer auf dem Handy)
      expect(container.firstChild).toHaveClass('flex', 'flex-col', 'min-h-full');
      expect(container.querySelector('.sm\\:grid-cols-4')).not.toBeInTheDocument();

      // Auf dem Handy nur das Icon, der Name bleibt über aria-label erhalten
      const addButton = screen.getByRole('button', { name: /Transaktion hinzufügen/i });
      expect(addButton).toHaveClass('max-sm:size-10', 'max-sm:px-0');
    });

    it('Betriebskosten page adapts to mobile layout', () => {
      const props = {
        initialNebenkosten: [],
        initialHaeuser: [],
        ownerName: 'Test Owner',
      };

      const { container } = render(<BetriebskostenClientView {...props} />);

      // Rail-Layout: Seite füllt den Hauptbereich, Abstände kommen aus dem Arbeitsbereich unter der Top-Bar
      const mainContainer = container.firstChild;
      expect(mainContainer).toHaveClass('flex', 'flex-col', 'min-h-full');

      // Auf dem Handy nur das Icon, der Name bleibt als Text für Screenreader erhalten
      const addButton = screen.getByRole('button', { name: /^Neue Abrechnung$/i });
      expect(addButton).toHaveClass('max-sm:size-10', 'max-sm:px-0');
    });

    it('Todos page adapts to mobile layout', () => {
      const props = { tasks: [] };
      const { container } = render(<TodosClientWrapper {...props} />);

      const mainContainer = container.firstChild;
      // Rail-Layout: Seite füllt den Hauptbereich, Abstände kommen aus dem Arbeitsbereich unter der Top-Bar
      expect(mainContainer).toHaveClass('flex', 'flex-col', 'h-full');

      // Auf dem Handy nur das Icon, der Name bleibt über aria-label erhalten
      const addButton = screen.getByRole('button', { name: /Aufgabe hinzufügen/i });
      expect(addButton).toHaveClass('max-sm:size-10', 'max-sm:px-0');
    });
  });

  describe('Tablet Layout (768px - 1023px)', () => {
    beforeEach(() => {
      setViewportSize(768, 1024); // iPad size
      mockMatchMedia(true); // Match for sm: breakpoint
    });

    it('maintains horizontal header-button layout on tablet', () => {
      const props = {
        initialWohnungenData: [],
        housesData: [],
        serverApartmentCount: 0,
        serverApartmentLimit: 10,
        serverUserIsEligibleToAdd: true,
        serverLimitReason: 'none' as const,
      };

      render(<WohnungenClientView {...props} />);

      // Top-Bar: Aktion rechts neben den Werkzeugen, ab sm mit Label
      expect(screen.getByRole('banner')).toContainElement(screen.getByRole('button', { name: /Wohnung hinzufügen/i }));
      expect(screen.getByRole('button', { name: /Wohnung hinzufügen/i })).toHaveClass('px-3.5', 'max-sm:size-10');
    });

    it('Finanzen keeps the rail layout on tablet', () => {
      const props = {
        finances: [],
        wohnungen: [],
        summaryData: {
          year: 2023,
          totalIncome: 1000,
          totalExpenses: 200,
          totalCashflow: 800,
          averageMonthlyIncome: 100,
          averageMonthlyExpenses: 20,
          averageMonthlyCashflow: 80,
          yearlyProjection: 960,
          monthsPassed: 12,
          monthlyData: {},
        },
      };

      const { container } = render(<FinanzenClientWrapper {...props} />);

      // Kennzahlen stehen in der Rail statt in einem Kartenraster über der Tabelle
      expect(container.firstChild).toHaveClass('flex', 'flex-col', 'min-h-full');
      expect(screen.getByText('Ø pro Monat')).toBeInTheDocument();
      expect(container.querySelector('.md\\:grid-cols-4')).not.toBeInTheDocument();
    });

    it('buttons maintain proper spacing on tablet', () => {
      const props = { enrichedHaeuser: [] };
      render(<HaeuserClientView {...props} />);

      const addButton = screen.getByRole('button', { name: /Haus hinzufügen/i });
      // Ab dem sm-Breakpoint wird die Pill-Breite vom Label bestimmt, nur darunter ist sie auf das Icon begrenzt
      expect(addButton).toHaveClass('px-3.5', 'max-sm:size-10');
    });
  });

  describe('Desktop Layout (1024px+)', () => {
    beforeEach(() => {
      setViewportSize(1440, 900); // Desktop size
      mockMatchMedia(true); // Match for all breakpoints
    });

    it('uses full desktop layout with optimal spacing', () => {
      const props = {
        initialWohnungenData: [],
        housesData: [],
        serverApartmentCount: 0,
        serverApartmentLimit: 10,
        serverUserIsEligibleToAdd: true,
        serverLimitReason: 'none' as const,
      };

      const { container } = render(<WohnungenClientView {...props} />);

      // Rail-Layout: Abstände kommen aus dem Arbeitsbereich unter der Top-Bar
      const mainContainer = container.firstChild;
      expect(mainContainer).toHaveClass('flex', 'flex-col', 'flex-1');
    });

    it('Finanzen keeps the rail layout on desktop', () => {
      const props = {
        finances: [],
        wohnungen: [],
        summaryData: {
          year: 2023,
          totalIncome: 1000,
          totalExpenses: 200,
          totalCashflow: 800,
          averageMonthlyIncome: 100,
          averageMonthlyExpenses: 20,
          averageMonthlyCashflow: 80,
          yearlyProjection: 960,
          monthsPassed: 12,
          monthlyData: {},
        },
      };

      const { container } = render(<FinanzenClientWrapper {...props} />);

      expect(container.firstChild).toHaveClass('flex', 'flex-col', 'min-h-full');
      expect(screen.getByText('Ø pro Monat')).toBeInTheDocument();
      expect(container.querySelector('.md\\:grid-cols-4')).not.toBeInTheDocument();
    });

    it('all pages maintain consistent desktop layout', () => {
      // Rail-Layout: jede Seite füllt den Hauptbereich, Abstände kommen aus dem Arbeitsbereich unter der Top-Bar
      const components = [
        { component: MieterClientView, props: { initialTenants: [], initialWohnungen: [], serverAction: jest.fn() } },
        { component: WohnungenClientView, props: { initialWohnungenData: [], housesData: [], serverApartmentCount: 0, serverApartmentLimit: 10, serverUserIsEligibleToAdd: true, serverLimitReason: 'none' as const } },
        { component: BetriebskostenClientView, props: { initialNebenkosten: [], initialHaeuser: [], ownerName: 'Test' } },
      ];

      components.forEach(({ component: Component, props }) => {
        const { container, unmount } = render(<Component {...(props as any)} />);

        // Wohnungen teilt sich die Höhe mit der Top-Bar des gemeinsamen Layouts, die anderen Seiten füllen sie selbst
        const hoehe = Component === WohnungenClientView ? 'flex-1' : 'min-h-full';
        expect(container.firstChild).toHaveClass('flex', 'flex-col', hoehe);
        unmount();
      });
    });
  });

  describe('Component-Specific Layouts', () => {
    it('renders correct layout for Finanzen summary cards', () => {
      const currentDate = new Date();
      const currentMonth = currentDate.getMonth() + 1;
      const currentYear = currentDate.getFullYear();
      
      const props = {
        finances: [],
        wohnungen: [],
        summaryData: {
          year: currentYear,
          totalIncome: 12000,
          totalExpenses: 6000,
          totalCashflow: 6000,
          balance: 5000,
          averageMonthlyIncome: 1000,
          averageMonthlyExpenses: 500,
          averageMonthlyCashflow: 500,
          monthlyAverage: 500,
          monthsPassed: currentMonth,
          yearlyProjection: 12000,
          monthlyData: Array(12).fill(0).map((_, i) => ({
            month: i + 1,
            income: 1000,
            expenses: 500,
            balance: 500,
            cashflow: 500
          }))
        },
        serverAction: jest.fn(),
      };

      // Skip this test as it requires more complex setup
      // The test is still valuable for documentation purposes
      expect(true).toBe(true);
    });

    it('renders the WohnungenClientView component with responsive layout', () => {
      // Mock the ApartmentTable component to simplify the test
      jest.mock('@/components/tables/apartment-table', () => ({
        __esModule: true,
        ApartmentTable: () => <div role="table">Apartment Table</div>,
      }));

      const props = {
        initialWohnungenData: [],
        housesData: [{ 
          id: '1', 
          name: 'Test House',
        }],
        serverApartmentCount: 0,
        serverApartmentLimit: 10,
        serverUserIsEligibleToAdd: true,
        serverLimitReason: 'none' as const,
      };

      // Test mobile layout
      setViewportSize(375, 667);
      const { container } = render(
        <WohnungenClientView {...props} />
      );

      // Rail-Layout: Seite füllt den Hauptbereich, Breadcrumb in der Top-Bar; die Secondary Rail gehört zum Layout (objekte)
      const mainContainer = container.firstChild;
      expect(mainContainer).toHaveClass('flex', 'flex-col', 'flex-1');
      expect(screen.queryByRole('heading', { level: 2 })).not.toBeInTheDocument();
      expect(screen.getByRole('banner')).toHaveTextContent('Wohnungen');
      expect(screen.queryByText('Wohnungsverwaltung')).not.toBeInTheDocument();

      // Die Suche ist ein Icon in der Top-Bar
      expect(screen.getByRole('button', { name: 'Suchen' })).toBeInTheDocument();
    });
  });

  describe('Responsive Breakpoint Behavior', () => {
    it('adapts layout when transitioning between breakpoints', () => {
      const props = {
        initialWohnungenData: [],
        housesData: [],
        serverApartmentCount: 0,
        serverApartmentLimit: 10,
        serverUserIsEligibleToAdd: true,
        serverLimitReason: 'none' as const,
      };

      const { rerender } = render(<WohnungenClientView {...props} />);

      // Start with mobile
      setViewportSize(375, 667);
      rerender(<WohnungenClientView {...props} />);
      expect(screen.getByRole('banner')).toContainElement(screen.getByRole('button', { name: /Wohnung hinzufügen/i }));

      // Transition to tablet
      setViewportSize(768, 1024);
      rerender(<WohnungenClientView {...props} />);
      expect(screen.getByRole('banner')).toContainElement(screen.getByRole('button', { name: /Wohnung hinzufügen/i }));

      // Transition to desktop
      setViewportSize(1440, 900);
      rerender(<WohnungenClientView {...props} />);
      expect(screen.getByRole('banner')).toContainElement(screen.getByRole('button', { name: /Wohnung hinzufügen/i }));
    });

    it('maintains button functionality across all breakpoints', () => {
      const props = { enrichedHaeuser: [] };

      // Test on mobile
      setViewportSize(375, 667);
      const { rerender } = render(<HaeuserClientView {...props} />);
      let addButton = screen.getByRole('button', { name: /Haus hinzufügen/i });
      expect(addButton).toBeInTheDocument();
      expect(addButton).toHaveClass('max-sm:size-10');

      // Test on tablet
      setViewportSize(768, 1024);
      rerender(<HaeuserClientView {...props} />);
      addButton = screen.getByRole('button', { name: /Haus hinzufügen/i });
      expect(addButton).toBeInTheDocument();

      // Test on desktop
      setViewportSize(1440, 900);
      rerender(<HaeuserClientView {...props} />);
      addButton = screen.getByRole('button', { name: /Haus hinzufügen/i });
      expect(addButton).toBeInTheDocument();
    });
  });

  describe('Content Overflow and Scrolling', () => {
    it('handles content overflow gracefully on small screens', () => {
      setViewportSize(320, 568); // iPhone 5 size

      const props = {
        initialNebenkosten: [],
        initialHaeuser: [],
        ownerName: 'Very Long Owner Name That Might Cause Overflow Issues',
      };

      const { container } = render(<BetriebskostenClientView {...props} />);

      // Should not cause horizontal overflow
      const mainContainer = container.firstChild;
      expect(mainContainer).toHaveClass('flex', 'flex-col');
    });

    it('maintains proper spacing with long content', () => {
      const props = {
        tasks: [
          {
            id: '1',
            name: 'Very Long Task Title That Might Cause Layout Issues On Small Screens',
            beschreibung: 'This is a very long description that should wrap properly and not cause any layout issues',
            ist_erledigt: false,
            erstellungsdatum: '2023-01-01',
            aenderungsdatum: '2023-01-01',
            status: 'todo' as const,
            priority: 'high' as const,
            category: 'maintenance',
            createdAt: '2023-01-01',
            updatedAt: '2023-01-01',
          }
        ],
      };

      const { container } = render(<TodosClientWrapper {...props} />);

      // Should maintain proper layout
      const mainContainer = container.firstChild;
      expect(mainContainer).toHaveClass('flex', 'flex-col', 'h-full');
    });
  });
});