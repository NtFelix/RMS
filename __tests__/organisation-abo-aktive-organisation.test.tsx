/**
 * Die aktive Organisation steht nur in einem HttpOnly-Cookie: der Server-Client sieht sie, der
 * Browser-Client fällt auf die eigene Organisation des Nutzers zurück.
 */
import React from 'react';
import { render, renderHook, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import type { User } from '@supabase/supabase-js';
import SubscriptionLockedPage from '@/app/subscription-locked/page';
import { useApartmentUsage } from '@/hooks/use-apartment-usage';
import { useStorageUsage } from '@/hooks/use-storage-usage';
import { useSubscriptionUser } from '@/hooks/use-subscription-user';

const GB = 1024 ** 3;

function mockClientFuer(org: { wohnungen: number; speicher: number; priceId: string; darfVerwalten: boolean }) {
  return {
    auth: {
      getUser: async () => ({ data: { user: { id: 'user-1' } } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
    },
    rpc: async (name: string) =>
      name === 'calculate_storage_usage'
        ? { data: org.speicher, error: null }
        : {
            data: [{ stripe_subscription_status: 'active', stripe_price_id: org.priceId, darf_verwalten: org.darfVerwalten }],
            error: null,
          },
    from: () => ({ select: async () => ({ count: org.wohnungen, error: null }) }),
  };
}

const mockEigene = mockClientFuer({ wohnungen: 1, speicher: 100, priceId: 'price_eigene', darfVerwalten: true });
const mockAktive = mockClientFuer({ wohnungen: 7, speicher: 700, priceId: 'price_aktive', darfVerwalten: false });

jest.mock('@/utils/supabase/client', () => ({ createClient: () => mockEigene }));
jest.mock('@/lib/supabase-server', () => ({ createSupabaseServerClient: async () => mockAktive }));
jest.mock('next/navigation', () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock('@/components/dashboard/sidebar-shared', () => ({
  useSidebarOrganisations: () => ({ organisations: [], currentOrgId: null }),
}));
jest.mock('@/components/dashboard/shell/organisation-switch', () => ({ OrganisationSwitch: () => null }));

const user = { id: 'user-1' } as User;

describe('Abo im Browser bei fremder aktiver Organisation', () => {
  beforeEach(() => {
    global.fetch = jest.fn(async (url: string) => ({
      ok: true,
      json: async () =>
        url.endsWith('price_aktive')
          ? { limit_wohnungen: 20, storageLimit: 2 * GB }
          : url.endsWith('price_eigene')
            ? { limit_wohnungen: 5, storageLimit: GB }
            : [],
    })) as unknown as typeof fetch;
  });

  it('useSubscriptionUser liefert Tarif und Rechte der aktiven Organisation', async () => {
    const { result } = renderHook(() => useSubscriptionUser());

    await waitFor(() => expect(result.current.profile).not.toBeNull());
    expect(result.current.profile).toMatchObject({ stripe_price_id: 'price_aktive', darf_verwalten: false });
  });

  it('useApartmentUsage nimmt Anzahl und Limit der aktiven Organisation', async () => {
    const { result } = renderHook(() => useApartmentUsage(user));

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current).toMatchObject({ count: 7, limit: 20 });
  });

  it('useStorageUsage nimmt Nutzung und Limit der aktiven Organisation', async () => {
    const { result } = renderHook(() => useStorageUsage(user));

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current).toMatchObject({ usage: 700, limit: 2 * GB });
  });

  it('die Sperrseite bietet einem Mitglied nichts zum Kaufen an', async () => {
    render(<SubscriptionLockedPage />);

    expect(await screen.findByText(/Der Inhaber dieser Organisation muss das Abo abschließen/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Mit kostenlosem Plan fortfahren/ })).not.toBeInTheDocument();
  });
});
