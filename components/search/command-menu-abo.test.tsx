import type { ReactNode } from 'react';
import { act, render, screen } from '@testing-library/react';
import { CommandMenu } from '@/components/search/command-menu';
import { getUserSubscriptionContext } from '@/app/user-actions';

jest.mock('next/navigation', () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock('@/hooks/use-command-menu', () => ({ useCommandMenu: () => ({ open: true, setOpen: jest.fn() }) }));
jest.mock('@/hooks/use-search', () => ({
  useSearch: () => ({
    query: '', setQuery: jest.fn(), results: [], isLoading: false, error: null, clearSearch: jest.fn(),
    retry: jest.fn(), totalCount: 0, executionTime: 0, retryCount: 0, isOffline: false, lastSuccessfulQuery: '',
    suggestions: [], recentSearches: [], addToRecentSearches: jest.fn(),
  }),
}));
jest.mock('@/hooks/use-search-modal-integration', () => ({ useSearchModalIntegration: () => ({}) }));
jest.mock('@/app/user-actions', () => ({
  getUserSubscriptionContext: jest.fn(),
  getPlanApartmentLimit: jest.fn(),
  getUserApartmentCount: jest.fn(),
}));
jest.mock('@/components/ui/command', () => {
  const Huelle = ({ children }: { children?: ReactNode }) => <div>{children}</div>;
  return {
    Command: Huelle, CommandDialog: Huelle, CommandEmpty: Huelle, CommandGroup: Huelle, CommandItem: Huelle,
    CommandList: Huelle, CommandShortcut: Huelle, CommandInput: () => null,
  };
});

const mockKontext = getUserSubscriptionContext as jest.Mock;

async function oeffne() {
  await act(async () => {
    render(<CommandMenu />);
  });
}

describe('CommandMenu: Abonnement verwalten', () => {
  it('erscheint für den Inhaber', async () => {
    mockKontext.mockResolvedValue({ stripe_price_id: null, stripe_subscription_status: null, darf_verwalten: true });
    await oeffne();
    expect(screen.getByText('Abonnement verwalten')).toBeInTheDocument();
  });

  it('fehlt für andere Mitglieder und wenn das Recht nicht geladen werden kann', async () => {
    mockKontext.mockResolvedValueOnce({ stripe_price_id: null, stripe_subscription_status: 'active', darf_verwalten: false });
    await oeffne();
    expect(screen.getAllByText('Aufgabe hinzufügen').length).toBeGreaterThan(0);
    expect(screen.queryByText('Abonnement verwalten')).not.toBeInTheDocument();

    jest.spyOn(console, 'error').mockImplementationOnce(() => {});
    mockKontext.mockRejectedValueOnce(new Error('timeout'));
    await oeffne();
    expect(screen.queryByText('Abonnement verwalten')).not.toBeInTheDocument();
  });
});
