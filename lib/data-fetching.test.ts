// lib/data-fetching.test.ts
// import { getCurrentWohnungenCount, fetchUserProfile } from '../data-fetching';
import { createSupabaseServerClient } from './supabase-server';

jest.mock('./supabase-server', () => ({
  createSupabaseServerClient: jest.fn(),
}));

jest.mock('@/lib/server/organisation-abo', () => ({
  getOrganisationAbo: jest.fn(),
}));

jest.mock('./test-utils', () => ({
  isTestEnv: jest.fn(() => false),
}));

// Tests for fetchNebenkostenList and getHausGesamtFlaeche removed - functions replaced by optimized versions
// fetchNebenkostenListOptimized in betriebskosten-actions.ts uses get_nebenkosten_with_metrics database function

import { after } from 'next/server';

jest.mock('next/server', () => ({
  after: jest.fn(() => {
    throw new Error('after() must not be called from fetchWithRpcFallback');
  }),
}));

import { getCurrentWohnungenCount, fetchUserProfile, fetchWithRpcFallback } from './data-fetching';
import { getOrganisationAbo } from '@/lib/server/organisation-abo';

describe('getCurrentWohnungenCount', () => {
  const mockSupabaseClient = {
    from: jest.fn().mockReturnThis(),
    select: jest.fn(),
  };
  let consoleErrorSpy: jest.SpyInstance;

  beforeEach(() => {
    (createSupabaseServerClient as jest.Mock).mockReturnValue(mockSupabaseClient);
    mockSupabaseClient.from.mockClear();
    mockSupabaseClient.select.mockClear();
    // Spy on console.error before each test and restore it after each test
    consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    consoleErrorSpy.mockRestore();
  });

  it('should return the count of Wohnungen on successful retrieval', async () => {
    const userId = 'test-user-id';
    const mockCount = 5;
    mockSupabaseClient.select.mockResolvedValueOnce({ data: [], count: mockCount, error: null });

    const result = await getCurrentWohnungenCount(mockSupabaseClient as any, userId);

    expect(result).toBe(mockCount);
    expect(mockSupabaseClient.from).toHaveBeenCalledWith('Wohnungen');
    expect(mockSupabaseClient.select).toHaveBeenCalledWith('*', { count: 'exact', head: true });
  });

  it('should return 0 and log error if Supabase call fails', async () => {
    const userId = 'test-user-id';
    const dbError = new Error('Supabase DB Error');
    mockSupabaseClient.select.mockResolvedValueOnce({ data: null, count: null, error: dbError });

    const result = await getCurrentWohnungenCount(mockSupabaseClient as any, userId);

    expect(result).toBe(0);
    expect(consoleErrorSpy).toHaveBeenCalledWith('Error fetching Wohnungen count:', dbError);
  });

  it('should return 0 and log error if no userId is provided', async () => {
    const result = await getCurrentWohnungenCount(mockSupabaseClient as any, '');

    expect(result).toBe(0);
    expect(consoleErrorSpy).toHaveBeenCalledWith('getCurrentWohnungenCount: userId is required');
    expect(mockSupabaseClient.from).not.toHaveBeenCalled(); // Ensure DB is not called
  });

  it('should return 0 if Supabase returns null for count (no records found)', async () => {
    const userId = 'test-user-id';
    mockSupabaseClient.select.mockResolvedValueOnce({ data: [], count: null, error: null });

    const result = await getCurrentWohnungenCount(mockSupabaseClient as any, userId);

    expect(result).toBe(0);
    expect(mockSupabaseClient.from).toHaveBeenCalledWith('Wohnungen');
    expect(mockSupabaseClient.select).toHaveBeenCalledWith('*', { count: 'exact', head: true });
  });
});

describe('fetchUserProfile', () => {
  const mockSupabaseClient = {
    auth: {
      getUser: jest.fn(),
    },
    from: jest.fn().mockReturnThis(),
    select: jest.fn().mockReturnThis(),
    eq: jest.fn().mockReturnThis(),
    single: jest.fn(),
  };
  let consoleErrorSpy: jest.SpyInstance;
  let consoleLogSpy: jest.SpyInstance;

  beforeEach(() => {
    (createSupabaseServerClient as jest.Mock).mockReturnValue(mockSupabaseClient);
    jest.clearAllMocks(); // Clear all mocks before each test
    consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    consoleLogSpy = jest.spyOn(console, 'log').mockImplementation(() => {});
  });

  afterEach(() => {
    consoleErrorSpy.mockRestore();
    consoleLogSpy.mockRestore();
  });

  it('should return the subscription of the active organisation', async () => {
    const mockUser = { id: 'user-123', email: 'test@example.com' };
    mockSupabaseClient.auth.getUser.mockResolvedValueOnce({ data: { user: mockUser }, error: null });
    (getOrganisationAbo as jest.Mock).mockResolvedValueOnce({
      stripe_subscription_status: 'active',
      stripe_price_id: 'price_123',
      stripe_current_period_end: '2023-12-31T23:59:59.000Z',
      darf_verwalten: false,
    });

    const profile = await fetchUserProfile();

    expect(mockSupabaseClient.from).not.toHaveBeenCalled();
    expect(profile).toEqual({
      id: mockUser.id,
      email: mockUser.email,
      stripe_subscription_status: 'active',
      stripe_price_id: 'price_123',
      stripe_current_period_end: '2023-12-31T23:59:59.000Z',
      darf_verwalten: false,
    });
  });

  it.each([
    ['there is no membership', () => (getOrganisationAbo as jest.Mock).mockResolvedValueOnce(null)],
    ['the lookup fails', () => (getOrganisationAbo as jest.Mock).mockRejectedValueOnce(new Error('timeout'))],
  ])('should unlock nothing when %s', async (_label, arrange) => {
    mockSupabaseClient.auth.getUser.mockResolvedValueOnce({ data: { user: { id: 'user-456', email: 'another@example.com' } }, error: null });
    arrange();

    const profile = await fetchUserProfile();

    expect(profile).toEqual({
      id: 'user-456',
      email: 'another@example.com',
      stripe_subscription_status: null,
      stripe_price_id: null,
      stripe_current_period_end: null,
      darf_verwalten: false,
    });
  });

  it('should return null if user is not logged in', async () => {
    mockSupabaseClient.auth.getUser.mockResolvedValueOnce({ data: { user: null }, error: null });

    const profile = await fetchUserProfile();

    expect(profile).toBeNull();
    expect(mockSupabaseClient.from).not.toHaveBeenCalled();
  });
});

describe('fetchWithRpcFallback', () => {
  let consoleWarnSpy: jest.SpyInstance;

  beforeEach(() => {
    jest.clearAllMocks();
    consoleWarnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    consoleWarnSpy.mockRestore();
  });

  it('returns RPC data without invoking next/server after()', async () => {
    const mockSupabase = {
      rpc: jest.fn().mockResolvedValueOnce({ data: { haeuserCount: 3 }, error: null }),
    };
    const fallbackFn = jest.fn();

    const result = await fetchWithRpcFallback(
      mockSupabase as never,
      'get_dashboard_summary',
      {},
      fallbackFn,
      'dashboard_summary'
    );

    expect(result).toEqual({ haeuserCount: 3 });
    expect(fallbackFn).not.toHaveBeenCalled();
    expect(after).not.toHaveBeenCalled();
  });

  it('executes fallback when RPC fails without invoking next/server after()', async () => {
    const mockSupabase = {
      rpc: jest.fn().mockResolvedValueOnce({ data: null, error: new Error('RPC unavailable') }),
    };
    const fallbackFn = jest.fn().mockResolvedValueOnce({ haeuserCount: 1 });

    const result = await fetchWithRpcFallback(
      mockSupabase as never,
      'get_dashboard_summary',
      {},
      fallbackFn,
      'dashboard_summary'
    );

    expect(result).toEqual({ haeuserCount: 1 });
    expect(fallbackFn).toHaveBeenCalledTimes(1);
    expect(after).not.toHaveBeenCalled();
  });
});
