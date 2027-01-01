import type { ReactNode } from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { CommandMenu } from '@/components/search/command-menu';
import { toast } from '@/hooks/use-toast';

/** "Wohnung bearbeiten" aus der Suche: geht auch ohne haeuser:ansehen. Alle Daten sind synthetisch. */

const TREFFER = { id: 'w1', type: 'apartment', title: 'Wohnung 1', actions: [{ label: 'Bearbeiten' }] };
const WOHNUNGEN = [{ id: 'w1', name: 'Wohnung 1', haus_id: 'h1', Haeuser: { name: 'Musterhaus' } }];

const openWohnungModal = jest.fn();
jest.mock('@/hooks/use-modal-store', () => ({
  useModalStore: Object.assign(jest.fn(), { getState: () => ({ openWohnungModal: (...args: unknown[]) => openWohnungModal(...args) }) }),
}));
jest.mock('next/navigation', () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock('@/hooks/use-command-menu', () => ({ useCommandMenu: () => ({ open: true, setOpen: jest.fn() }) }));
jest.mock('@/hooks/use-search', () => ({
  useSearch: () => ({
    query: 'Wohnung', setQuery: jest.fn(), results: [TREFFER], isLoading: false, error: null, clearSearch: jest.fn(),
    retry: jest.fn(), totalCount: 1, executionTime: 0, retryCount: 0, isOffline: false, lastSuccessfulQuery: '',
    suggestions: [], recentSearches: [], addToRecentSearches: jest.fn(),
  }),
}));
jest.mock('@/hooks/use-search-modal-integration', () => ({ useSearchModalIntegration: () => ({}) }));
jest.mock('@/hooks/use-toast', () => ({ toast: jest.fn() }));
jest.mock('@/app/user-actions', () => ({
  getUserSubscriptionContext: jest.fn(async () => ({ darf_verwalten: false })),
  getPlanApartmentLimit: jest.fn(),
  getUserApartmentCount: jest.fn(),
}));
jest.mock('@/components/search/search-result-group', () => ({
  SearchResultGroup: ({ results, onAction }: { results: unknown[]; onAction: (r: unknown, i: number) => void }) => (
    <button onClick={() => onAction(results[0], 0)}>Treffer bearbeiten</button>
  ),
}));
jest.mock('@/components/ui/command', () => {
  const Huelle = ({ children }: { children?: ReactNode }) => <div>{children}</div>;
  return {
    Command: Huelle, CommandDialog: Huelle, CommandEmpty: Huelle, CommandGroup: Huelle, CommandItem: Huelle,
    CommandList: Huelle, CommandShortcut: Huelle, CommandInput: () => null,
  };
});

async function bearbeite(haeuser: { status: number; body: unknown }) {
  global.fetch = jest.fn(async (url: RequestInfo | URL) => {
    const { status, body } = String(url) === '/api/haeuser' ? haeuser : { status: 200, body: WOHNUNGEN };
    return { ok: status === 200, status, json: async () => body } as Response;
  }) as jest.Mock;
  await act(async () => {
    render(<CommandMenu />);
  });
  fireEvent.click(screen.getByText('Treffer bearbeiten'));
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(console, 'error').mockImplementation();
});

it('bietet mit Leserecht alle Häuser an', async () => {
  const haeuser = [{ id: 'h1', name: 'Musterhaus' }, { id: 'h2', name: 'Leeres Haus' }];
  await bearbeite({ status: 200, body: haeuser });
  await waitFor(() => expect(openWohnungModal).toHaveBeenCalled());
  expect(openWohnungModal.mock.calls[0][1]).toEqual(haeuser);
});

it('öffnet den Dialog auch ohne haeuser:ansehen, mit den Häusern der sichtbaren Wohnungen', async () => {
  await bearbeite({ status: 403, body: { error: 'Permission denied', code: 'PERMISSION_DENIED' } });
  await waitFor(() => expect(openWohnungModal).toHaveBeenCalled());
  expect(openWohnungModal.mock.calls[0][1]).toEqual([{ id: 'h1', name: 'Musterhaus' }]);
  expect(toast).not.toHaveBeenCalled();
  expect(console.error).not.toHaveBeenCalled();
});

it('meldet einen Fehler, wenn die Rechteprüfung selbst scheitert', async () => {
  await bearbeite({ status: 503, body: { error: 'Permission check failed', code: 'PERMISSION_CHECK_FAILED' } });
  await waitFor(() => expect(toast).toHaveBeenCalledWith(expect.objectContaining({ variant: 'destructive' })));
  expect(openWohnungModal).not.toHaveBeenCalled();
});
