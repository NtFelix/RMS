import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderInObjekteRahmen } from '@/__tests__/utils/objekte-rahmen';

// Create mock functions that can be tracked
const mockOpenWohnungModal = jest.fn();
const mockOpenHouseModal = jest.fn();
const mockOpenTenantModal = jest.fn();
const mockOpenBetriebskostenModal = jest.fn();
const mockOpenFinanceModal = jest.fn();
const mockOpenAufgabeModal = jest.fn();

// Mock all dependencies to focus on layout testing
jest.mock('@/hooks/use-modal-store', () => ({
  useModalStore: (selector?: (s: unknown) => unknown) => { const state = ({
    openWohnungModal: mockOpenWohnungModal,
    openHouseModal: mockOpenHouseModal,
    openTenantModal: mockOpenTenantModal,
    openBetriebskostenModal: mockOpenBetriebskostenModal,
    getState: () => ({
      openFinanceModal: mockOpenFinanceModal,
      openAufgabeModal: mockOpenAufgabeModal,
    }),
  }); return selector ? selector(state) : state },
}));

jest.mock('@/hooks/use-toast', () => ({
  useToast: () => ({ toast: jest.fn() }),
  toast: jest.fn(),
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

// Mock components that might cause issues
jest.mock('@/components/tables/apartment-table', () => ({
  ApartmentTable: () => <div role="table">Apartment Table</div>
}));

jest.mock('@/components/tables/house-table', () => ({
  HouseTable: () => <div role="table">House Table</div>
}));

jest.mock('@/components/tables/tenant-table', () => ({
  TenantTable: () => <div role="table">Tenant Table</div>
}));

jest.mock('@/components/tables/operating-costs-table', () => ({
  OperatingCostsTable: () => <div role="table">Operating Costs Table</div>
}));

jest.mock('@/components/finance/finance-visualization', () => ({
  FinanceVisualization: () => <div>Finance Visualization</div>
}));

global.fetch = jest.fn(() =>
  Promise.resolve({
    ok: true,
    json: () => Promise.resolve([]),
    headers: { get: () => '0' },
  })
) as jest.Mock;

describe('Layout Changes Integration Tests', () => {
  describe('Header-Button Layout Structure', () => {
    it('Wohnungen page has correct inline header-button layout', async () => {
      const WohnungenClientView = (await import('@/app/(dashboard)/(objekte)/wohnungen/client')).default;
      
      const props = {
        initialWohnungenData: [],
        housesData: [],
        serverApartmentCount: 0,
        serverApartmentLimit: 10,
        serverUserIsEligibleToAdd: true,
        serverLimitReason: 'none' as const,
      };

      render(<WohnungenClientView {...props} />);

      // Rail-Layout: Breadcrumb und Aktion in der Top-Bar statt Card-Kopf
      expect(screen.getByRole('banner')).toHaveTextContent('Wohnungen');
      expect(screen.getByRole('button', { name: /Wohnung hinzufügen/i })).toBeInTheDocument();
      expect(screen.queryByText('Wohnungsverwaltung')).not.toBeInTheDocument();
    });

    it('Häuser page has correct inline header-button layout', async () => {
      const HaeuserClientView = (await import('@/app/(dashboard)/(objekte)/haeuser/client-wrapper')).default;
      
      const props = { enrichedHaeuser: [] };
      const { container } = render(<HaeuserClientView {...props} />);

      // Rail-Layout: Breadcrumb und Aktion in der Top-Bar statt Card-Kopf
      expect(screen.getByRole('banner')).toHaveTextContent('Häuser');
      expect(screen.getByRole('button', { name: /Haus hinzufügen/i })).toBeInTheDocument();
      expect(screen.queryByText('Hausverwaltung')).not.toBeInTheDocument();
    });

    it('Mieter page has correct inline header-button layout', async () => {
      const MieterClientView = (await import('@/app/(dashboard)/mieter/client-wrapper')).default;
      
      const props = {
        initialTenants: [],
        initialWohnungen: [],
        serverAction: jest.fn(),
      };

      render(<MieterClientView {...props} />);

      // Rail-Layout: Breadcrumb und Aktion in der Top-Bar statt Card-Kopf
      expect(screen.getByRole('banner')).toHaveTextContent('Mieter');
      expect(screen.getByRole('button', { name: /Mieter hinzufügen/i })).toBeInTheDocument();
      expect(screen.queryByText('Mieterverwaltung')).not.toBeInTheDocument();
    });

    it('Betriebskosten page has correct inline header-button layout', async () => {
      const BetriebskostenClientView = (await import('@/app/(dashboard)/betriebskosten/client-wrapper')).default;
      
      const props = {
        initialNebenkosten: [],
        initialHaeuser: [],
        ownerName: 'Test Owner',
      };

      render(<BetriebskostenClientView {...props} />);

      // Rail-Layout: Breadcrumb und Aktion in der Top-Bar statt Card-Kopf
      expect(screen.getByRole('banner')).toHaveTextContent('Betriebskosten');
      expect(screen.getByRole('button', { name: /^Neue Abrechnung$/i })).toBeInTheDocument();
      expect(screen.queryByText('Betriebskostenübersicht')).not.toBeInTheDocument();
    });

    it('Todos page has correct inline header-button layout', async () => {
      const TodosClientWrapper = (await import('@/app/(dashboard)/todos/client-wrapper')).default;
      
      const props = { tasks: [] };
      render(<TodosClientWrapper {...props} />);

      // Rail-Layout: Breadcrumb und Aktion in der Top-Bar statt Card-Kopf
      expect(screen.getByRole('banner')).toHaveTextContent('Aufgaben');
      expect(screen.getByRole('button', { name: /Aufgabe hinzufügen/i })).toBeInTheDocument();
      expect(screen.queryByText('Aufgaben Board')).not.toBeInTheDocument();
    });
  });

  describe('Finanzen Special Layout', () => {
    it('has summary figures and saldo in the rail', async () => {
      const FinanzenClientWrapper = (await import('@/app/(dashboard)/finanzen/client-wrapper')).default;
      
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

      render(<FinanzenClientWrapper {...props} />);

      // Rail-Layout: Jahreskennzahlen und gefilterte Summen als Rail-Abschnitte statt Karten über der Tabelle
      expect(screen.getByText('Ø pro Monat')).toBeInTheDocument();
      expect(screen.getByText('Gefiltert')).toBeInTheDocument();
      expect(screen.getByText('Saldo')).toBeInTheDocument();
      expect(screen.queryByText('Ø Monatliche Einnahmen')).not.toBeInTheDocument();
    });
  });

  describe('Responsive Design Classes', () => {
    it('all pages have consistent responsive layout classes', async () => {
      const components = [
        { 
          component: (await import('@/app/(dashboard)/(objekte)/wohnungen/client')).default,
          props: { 
            initialWohnungenData: [], 
            housesData: [], 
            serverApartmentCount: 0, 
            serverApartmentLimit: 10, 
            serverUserIsEligibleToAdd: true, 
            serverLimitReason: 'none' as const 
          }
        },
        { 
          component: (await import('@/app/(dashboard)/(objekte)/haeuser/client-wrapper')).default,
          props: { enrichedHaeuser: [] }
        },
        { 
          component: (await import('@/app/(dashboard)/mieter/client-wrapper')).default,
          props: { initialTenants: [], initialWohnungen: [], serverAction: jest.fn() }
        },
        { 
          component: (await import('@/app/(dashboard)/betriebskosten/client-wrapper')).default,
          props: { initialNebenkosten: [], initialHaeuser: [], ownerName: 'Test' }
        },
        { 
          component: (await import('@/app/(dashboard)/todos/client-wrapper')).default,
          props: { tasks: [] }
        },
      ];

      for (const { component: Component, props } of components) {
        const { container } = render(<Component {...(props as any)} />);
        
        const mainContainer = container.firstChild;
        if (mainContainer) {
          const classes = Array.from((mainContainer as HTMLElement).classList);
          // Most pages use flex-col layout with gap-6 and p-4/sm:p-8
          // Todos fills the main area (h-full) instead of using the page padding
          expect(classes).toEqual(
            expect.arrayContaining(['flex', 'flex-col'])
          );
        }
      }
    });

    it('buttons have responsive width classes', async () => {
      const WohnungenClientView = (await import('@/app/(dashboard)/(objekte)/wohnungen/client')).default;
      
      const props = {
        initialWohnungenData: [],
        housesData: [],
        serverApartmentCount: 0,
        serverApartmentLimit: 10,
        serverUserIsEligibleToAdd: true,
        serverLimitReason: 'none' as const,
      };

      render(<WohnungenClientView {...props} />);

      // Auf dem Handy nur das Icon, ab sm bestimmt das Label die Breite
      const addButton = screen.getByRole('button', { name: /Wohnung hinzufügen/i });
      expect(addButton).toHaveClass('px-3.5', 'max-sm:size-10');
    });
  });

  describe('Button Functionality', () => {
    it('buttons are clickable and trigger modal functions', async () => {
      // Clear any previous calls
      mockOpenWohnungModal.mockClear();

      const WohnungenClientView = (await import('@/app/(dashboard)/(objekte)/wohnungen/client')).default;
      
      const props = {
        initialWohnungenData: [],
        housesData: [],
        serverApartmentCount: 0,
        serverApartmentLimit: 10,
        serverUserIsEligibleToAdd: true,
        serverLimitReason: 'none' as const,
      };

      const user = userEvent.setup();
      render(<WohnungenClientView {...props} />);

      const addButton = screen.getByRole('button', { name: /Wohnung hinzufügen/i });
      await user.click(addButton);

      expect(mockOpenWohnungModal).toHaveBeenCalled();
    });
  });

  describe('Accessibility Basics', () => {
    // Spy auf usePathname aus renderInObjekteRahmen zurücksetzen
    afterEach(() => {
      jest.restoreAllMocks();
    });

    it('buttons have proper roles and are keyboard accessible', async () => {
      const WohnungenClientView = (await import('@/app/(dashboard)/(objekte)/wohnungen/client')).default;
      
      const props = {
        initialWohnungenData: [],
        housesData: [],
        serverApartmentCount: 0,
        serverApartmentLimit: 10,
        serverUserIsEligibleToAdd: true,
        serverLimitReason: 'none' as const,
      };

      render(<WohnungenClientView {...props} />);

      const addButton = screen.getByRole('button', { name: /Wohnung hinzufügen/i });
      
      // Should be focusable
      addButton.focus();
      expect(addButton).toHaveFocus();
      
      // Should have accessible name
      expect(addButton).toHaveAccessibleName();
    });

    it('maintains proper heading structure', async () => {
      const HaeuserClientView = (await import('@/app/(dashboard)/(objekte)/haeuser/client-wrapper')).default;
      
      const props = { enrichedHaeuser: [] };
      renderInObjekteRahmen(<HaeuserClientView {...props} />, { pathname: '/haeuser' });

      // Der Bereichstitel steht als Überschrift in der Rail des Layouts (objekte), der Seitenname in der Breadcrumb
      expect(screen.getByRole('heading', { level: 2, name: 'Objekte' })).toBeInTheDocument();
      expect(screen.getByRole('banner')).toHaveTextContent('Häuser');
    });
  });

  describe('Card Structure', () => {
    it('all pages use consistent card structure', async () => {
      // Häuser und Mieter haben im Rail-Layout keine Card mehr um die Tabelle
      const BetriebskostenClientView = (await import('@/app/(dashboard)/betriebskosten/client-wrapper')).default;
      
      const props = {
        initialNebenkosten: [],
        initialHaeuser: [],
        ownerName: 'Test Owner',
      };

      const { container } = render(<BetriebskostenClientView {...props} />);

      // Should have card with proper classes
      const card = container.querySelector('[class*="rounded-xl"][class*="shadow-md"]');
      expect(card).toBeInTheDocument();
    });
  });

  describe('Content Integration', () => {
    it('pages render tables and filters correctly', async () => {
      const TodosClientWrapper = (await import('@/app/(dashboard)/todos/client-wrapper')).default;
      
      const props = { tasks: [] };
      render(<TodosClientWrapper {...props} />);

      // Should render the tasks list in the rail and the calendar
      expect(screen.getByText('Aufgabenliste')).toBeInTheDocument();
      expect(screen.getByRole('banner')).toHaveTextContent('Aufgaben');
    });
  });
});