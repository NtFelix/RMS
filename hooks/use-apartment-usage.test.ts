import { renderHook, waitFor } from '@testing-library/react';
import type { User } from '@supabase/supabase-js';
import { useApartmentUsage } from '@/hooks/use-apartment-usage';

const mockRpc = jest.fn();
const mockClient = {
  auth: { getUser: async () => ({ data: { user }, error: null }) },
  rpc: mockRpc,
  from: () => ({ select: async () => ({ count: 2, error: null }) }),
};

jest.mock('@/lib/supabase-server', () => ({ createSupabaseServerClient: async () => mockClient }));

const user = { id: 'user-1' } as User;
const abo = (status: string) => ({ data: [{ stripe_subscription_status: status, stripe_price_id: 'price_1' }], error: null });

async function renderLoaded() {
  const { result } = renderHook(() => useApartmentUsage(user));
  await waitFor(() => expect(result.current.isLoading).toBe(false));
  return result;
}

describe('useApartmentUsage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    global.fetch = jest.fn().mockResolvedValue({ ok: true, json: async () => ({ limit_wohnungen: 20 }) }) as unknown as typeof fetch;
  });

  it('takes the limit from the plan of the organisation', async () => {
    mockRpc.mockResolvedValue(abo('active'));

    expect((await renderLoaded()).current.limit).toBe(20);
  });

  it('is 0 without an active subscription', async () => {
    mockRpc.mockResolvedValue(abo('inactive'));

    expect((await renderLoaded()).current.limit).toBe(0);
  });

  it.each([
    ['the subscription', () => mockRpc.mockResolvedValue({ data: null, error: new Error('timeout') })],
    ['the plan', () => {
      mockRpc.mockResolvedValue(abo('active'));
      global.fetch = jest.fn().mockResolvedValue({ ok: false }) as unknown as typeof fetch;
    }],
  ])('never reports "unlimited" when %s cannot be loaded', async (_label, arrange) => {
    const consoleSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    arrange();

    const result = await renderLoaded();

    expect(result.current.limit).toBe(0);
    expect(result.current.error).not.toBeNull();
    consoleSpy.mockRestore();
  });
});
