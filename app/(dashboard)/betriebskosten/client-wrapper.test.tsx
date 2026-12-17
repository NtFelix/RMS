import { RAIL_STAT_STACKED_CLASS } from '@/components/dashboard/dashboard-layout-classes';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { getMieterByHausIdAction } from '@/app/mieter-actions';
import BetriebskostenClientWrapper from './client-wrapper';
import { useModalStore } from '@/hooks/use-modal-store';
import { useToast } from '@/hooks/use-toast';
import { useRouter } from 'next/navigation';
import { deleteNebenkosten } from '@/app/betriebskosten-actions';

// Mock the modal store
const mockModalStore = {
  isTenantModalOpen: false,
  tenantInitialData: undefined,
  tenantModalWohnungen: [],
  isTenantModalDirty: false,
  openTenantModal: jest.fn(),
  closeTenantModal: jest.fn(),
  setTenantModalDirty: jest.fn(),
  
  isHouseModalOpen: false,
  houseInitialData: undefined,
  houseModalOnSuccess: undefined,
  isHouseModalDirty: false,
  openHouseModal: jest.fn(),
  closeHouseModal: jest.fn(),
  
  isBetriebskostenModalOpen: false,
  betriebskostenInitialData: undefined,
  betriebskostenModalHaeuser: [],
  openBetriebskostenModal: jest.fn(),
  closeBetriebskostenModal: jest.fn(),
  setBetriebskostenModalDirty: jest.fn(),
};

jest.mock('@/hooks/use-modal-store', () => ({
  useModalStore: (selector?: (s: unknown) => unknown) => { const state = mockModalStore; return selector ? selector(state) : state },
}));

jest.mock('@/hooks/use-toast', () => ({
  useToast: jest.fn(),
}));

jest.mock('next/navigation', () => ({
  useRouter: jest.fn(),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/',
}));

jest.mock('@/app/mieter-actions', () => ({
  deleteNebenkosten: jest.fn(),
  getMieterByHausIdAction: jest.fn(),
}));

jest.mock('@/components/abrechnung/create-abrechnung-dropdown', () => ({
  CreateAbrechnungDropdown: ({ onBlankClick, buttonText }: any) => (
    <button onClick={onBlankClick}>{buttonText}</button>
  ),
}));

const mockOpenBetriebskostenModal = jest.fn();
const mockToast = jest.fn();
const mockRouterRefresh = jest.fn();

const defaultProps = {
  initialNebenkosten: [],
  initialHaeuser: [],
  userId: 'user123',
  ownerName: 'Test Owner',
};

const mockNebenkostenData = [{ 
  id: 'nk1', 
  jahr: '2023', 
  Haeuser: { name: 'Haus A' }, 
  nebenkostenart: ['Strom'], 
  betrag: [100], 
  berechnungsart: ['Einheit'], 
  wasserkosten: 50, 
  haeuser_id: 'h1', 
  erstellt_von: 'u1' 
}];

const mockHaeuserData = [{ 
  id: 'h1', 
  name: 'Haus A', 
  ort: 'Ort A', 
  strasse: 'Strasse A', 
  erstellt_von: 'u1'
}];

const mockUserId = "user123";

describe('BetriebskostenClientWrapper', () => {
  beforeEach(() => {
    (useToast as jest.Mock).mockReturnValue({
      toast: mockToast,
    });
    (useRouter as jest.Mock).mockReturnValue({
      refresh: mockRouterRefresh,
    });
    jest.clearAllMocks();
    
    // Mock getMieterByHausIdAction
    (getMieterByHausIdAction as jest.Mock).mockResolvedValue({
      success: true,
      data: [{ id: 't1', name: 'Test Mieter' }]
    });
    
    // Reset modal store mock functions
    mockModalStore.openBetriebskostenModal.mockClear();
    mockModalStore.closeBetriebskostenModal.mockClear();
    mockModalStore.setBetriebskostenModalDirty.mockClear();
  });

  it('renders correctly with initial data', () => {
    render(<BetriebskostenClientWrapper {...defaultProps} />);
    // Rail-Layout: Titel in der Secondary Rail, Breadcrumb und Aktion in der Top-Bar
    expect(screen.getByRole('heading', { name: 'Betriebskosten' })).toBeInTheDocument();
    expect(screen.getByRole('banner')).toHaveTextContent('Betriebskosten');
    expect(screen.getByRole('button', { name: /^Neue Abrechnung$/i })).toBeInTheDocument();
    expect(screen.queryByText('Betriebskostenübersicht')).not.toBeInTheDocument();
  });

  it('renders the views and key figures in the rail', () => {
    render(<BetriebskostenClientWrapper {...defaultProps} />);

    expect(screen.getByRole('button', { name: 'Betriebskosten' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Übersicht' })).toHaveAttribute('aria-pressed', 'false');
    ['Gesamtkosten', 'Abrechnungen', 'Ø Index pro m²', 'Ø je Abrechnung'].forEach((label) =>
      expect(screen.getByText(label)).toBeInTheDocument()
    );
  });

  it('shows the key figures stacked: title on its own line, value on the line below', () => {
    render(<BetriebskostenClientWrapper {...defaultProps} />);

    ['Gesamtkosten', 'Abrechnungen', 'Ø Index pro m²', 'Ø je Abrechnung'].forEach((label) => {
      const titleLine = screen.getByText(label).parentElement as HTMLElement;
      const row = titleLine.parentElement as HTMLElement;
      // Gleiche Klassen wie RailStat layout="stacked" und wie der Skeleton (RAIL_STAT_STACKED_CLASS): 16 + 4 + 24 px plus Padding
      expect(row.className).toBe(RAIL_STAT_STACKED_CLASS);
      expect(row.children).toHaveLength(2);
      expect(titleLine).toHaveClass('h-4');
      expect(row.children[1]).toHaveClass('h-6');
      // Der Titel konkurriert nicht mit dem Wert um die Breite: der Wert steht nicht in der Titelzeile
      expect(titleLine).not.toHaveTextContent(/\d/);
    });
  });

  it('renders the quick filters with counts in the rail', () => {
    render(<BetriebskostenClientWrapper {...defaultProps} />);
    
    // Check if the filter entries are rendered
    expect(screen.getByText('Alle Abrechnungen')).toBeInTheDocument();
    expect(screen.getByText('Aktuelles Jahr')).toBeInTheDocument();
    expect(screen.getByText('Vorherige Abrechnungen')).toBeInTheDocument();
    expect(screen.getByTestId('filter-all')).toHaveAttribute('aria-pressed', 'true');
  });

  it('renders the table with correct headers', () => {
    render(<BetriebskostenClientWrapper {...defaultProps} />);
    
    // Check if the table headers are rendered
    expect(screen.getByText('Zeitraum')).toBeInTheDocument();
    expect(screen.getByText('Haus')).toBeInTheDocument();
    expect(screen.getByText('Kostenarten')).toBeInTheDocument();
    expect(screen.getByText('Beträge')).toBeInTheDocument();
    expect(screen.getByText('Berechnungsarten')).toBeInTheDocument();
    expect(screen.getByText('Zählerkosten')).toBeInTheDocument();
  });

  it('displays a message when no data is available', () => {
    render(<BetriebskostenClientWrapper {...defaultProps} initialNebenkosten={[]} />);
    
    // Check if the no data message is displayed
    expect(screen.getByText('Keine Betriebskostenabrechnungen gefunden.')).toBeInTheDocument();
  });

  it('calls openBetriebskostenModal when the "Neue Abrechnung" button is clicked', async () => {
    render(<BetriebskostenClientWrapper {...defaultProps} initialHaeuser={mockHaeuserData} />);
    
    // Find and click the create button of the top bar
    const createButton = screen.getByRole('button', { name: /^Neue Abrechnung$/i });
    await act(async () => {
      fireEvent.click(createButton);
    });
    
    // Check if the modal store's openBetriebskostenModal was called
    expect(mockModalStore.openBetriebskostenModal).toHaveBeenCalled();
  });

  describe('Anleitung', () => {
    it('shows the guide by default and hides it when the server read the dismissed cookie', () => {
      const { unmount } = render(<BetriebskostenClientWrapper {...defaultProps} />);
      expect(screen.getByText('Anleitung: Betriebskostenabrechnung')).toBeInTheDocument();
      unmount();

      render(<BetriebskostenClientWrapper {...defaultProps} initialShowGuide={false} />);
      expect(screen.queryByText('Anleitung: Betriebskostenabrechnung')).not.toBeInTheDocument();
    });

    it('follows the value of the server, not document.cookie (server HTML and hydration agree)', () => {
      document.cookie = 'hideBetriebskostenGuide=true; path=/';
      try {
        render(<BetriebskostenClientWrapper {...defaultProps} initialShowGuide />);
        expect(screen.getByText('Anleitung: Betriebskostenabrechnung')).toBeInTheDocument();
      } finally {
        document.cookie = 'hideBetriebskostenGuide=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/';
      }
    });
  });
});
