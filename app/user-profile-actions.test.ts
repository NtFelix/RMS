
import { getUserProfileForSettings, getBillingAddress, updateBillingAddress, createSetupIntent } from '@/app/user-profile-actions';
import { getCurrentWohnungenCount } from '@/lib/data-fetching';
import { getPlanDetails } from '@/lib/stripe-server';
import Stripe from 'stripe';

// Mock dependencies
jest.mock('@/lib/data-fetching', () => ({
  getCurrentWohnungenCount: jest.fn(),
}));

jest.mock('@/lib/stripe-server', () => ({
  getPlanDetails: jest.fn(),
}));

// Mock Supabase
const mockSingle = jest.fn();
const mockSelect = jest.fn();
const mockRpc = jest.fn();
// Statistik-RPC; get_organisation_abo wird aus der Zeile von mockSingle abgeleitet
const mockAboRpc = jest.fn();
const mockKennungen = jest.fn();
const mockSupabase = {
  from: jest.fn(() => ({
    select: mockSelect,
  })),
  rpc: jest.fn((name: string) => (name === 'get_organisation_abo' ? mockAboRpc() : mockRpc(name))),
  auth: {
    getUser: jest.fn(),
  },
};

jest.mock('@/lib/supabase-server', () => ({
  createSupabaseServerClient: jest.fn(() => mockSupabase),
}));

// Mock Stripe
const mockStripeCustomersRetrieve = jest.fn();
const mockStripeCustomersUpdate = jest.fn();
const mockStripeSetupIntentsCreate = jest.fn();

jest.mock('stripe', () => {
  return jest.fn().mockImplementation(() => ({
    customers: {
      retrieve: mockStripeCustomersRetrieve,
      update: mockStripeCustomersUpdate,
    },
    setupIntents: {
      create: mockStripeSetupIntentsCreate,
    },
  }));
});

describe('User Profile Actions', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    process.env.STRIPE_SECRET_KEY = 'sk_test_123';

    // Reset and mock auth.getUser by default to prevent cross-test contamination
    mockSupabase.auth.getUser.mockReset();
    mockSupabase.auth.getUser.mockResolvedValue({
      data: { user: { id: 'user-1', email: 'test@example.com' } },
      error: null,
    });

    // Default Supabase mocks
    mockSelect.mockReturnValue({
        eq: jest.fn().mockReturnValue({
            single: mockSingle,
            maybeSingle: mockKennungen
        })
    });

    mockSingle.mockResolvedValue({ data: { id: 'user-1', stripe_customer_id: 'cus_123' }, error: null });

    mockKennungen.mockResolvedValue({ data: { stripe_customer_id: 'cus_123', stripe_subscription_id: 'sub_123' }, error: null });
    mockAboRpc.mockImplementation(async () => {
        const { data } = (await mockSingle()) ?? {};
        return { data: [{ stripe_subscription_status: 'inactive', stripe_price_id: null, ...data, organisation_id: 'org-1', darf_ansehen: true, darf_verwalten: true }], error: null };
    });

    mockRpc.mockReset();
    mockRpc.mockResolvedValue({ data: [{ dokumente_anzahl: 0, speicher_bytes: 0 }], error: null });

    // Default Stripe mocks
    mockStripeCustomersRetrieve.mockResolvedValue({
        id: 'cus_123',
        name: 'John Doe',
        email: 'john@example.com',
        deleted: false,
        address: {
            line1: '123 Main St',
            city: 'Berlin',
            country: 'DE',
            postal_code: '10115'
        }
    });

    mockStripeCustomersUpdate.mockResolvedValue({});

    mockStripeSetupIntentsCreate.mockResolvedValue({
        client_secret: 'seti_secret_123'
    });
  });

  describe('getUserProfileForSettings', () => {
    it('should return user profile with subscription details', async () => {
        // Mock auth user
        mockSupabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'user-1', email: 'test@test.com' } }, error: null });

        // Mock profile
        mockSingle.mockResolvedValue({
            data: {
                id: 'user-1',
                stripe_price_id: 'price_123',
                stripe_subscription_status: 'active'
            },
            error: null
        });

        // Mock helpers
        (getCurrentWohnungenCount as jest.Mock).mockResolvedValue(5);
        (getPlanDetails as jest.Mock).mockResolvedValue({ name: 'Pro Plan' });

        const result = await getUserProfileForSettings();

        if ('error' in result) throw new Error(result.error);

        expect(result.email).toBe('test@test.com');
        expect(result.currentWohnungenCount).toBe(5);
        expect(result.activePlan?.name).toBe('Pro Plan');
        expect(result.hasActiveSubscription).toBe(true);
    });

    it('should return the pre-computed storage statistics of the organisation', async () => {
        mockSingle.mockResolvedValue({
            data: { id: 'user-1', stripe_price_id: 'price_123', stripe_subscription_status: 'active' },
            error: null
        });
        (getCurrentWohnungenCount as jest.Mock).mockResolvedValue(1);
        (getPlanDetails as jest.Mock).mockResolvedValue({ name: 'Pro Plan', storageLimit: 1073741824 });
        mockRpc.mockResolvedValue({
            data: [{ dokumente_anzahl: 42, speicher_bytes: 5242880 }],
            error: null
        });

        const result = await getUserProfileForSettings({ includeStorage: true });

        if ('error' in result) throw new Error(result.error);

        expect(mockRpc).toHaveBeenCalledWith('get_organisation_storage_stats');
        expect(result.storage).toEqual({ usedBytes: 5242880, documentCount: 42 });
        expect(result.storageLimit).toBe(1073741824);
    });

    it('should leave the storage values undefined if the statistics cannot be loaded', async () => {
        (getCurrentWohnungenCount as jest.Mock).mockResolvedValue(1);
        (getPlanDetails as jest.Mock).mockResolvedValue(null);
        mockRpc.mockResolvedValue({ data: null, error: { message: 'rpc failed' } });
        const consoleSpy = jest.spyOn(console, 'error').mockImplementation(() => {});

        const result = await getUserProfileForSettings({ includeStorage: true });
        consoleSpy.mockRestore();

        if ('error' in result) throw new Error(result.error);

        expect(result.storage).toBeUndefined();
    });

    it.each([
        ['an inactive subscription', { id: 'user-1', stripe_subscription_status: 'inactive' }],
        ['a past_due subscription', { id: 'user-1', stripe_price_id: 'price_123', stripe_subscription_status: 'past_due' }],
    ])('should resolve storageLimit 0 (no storage) for %s', async (_label, profile) => {
        mockSingle.mockResolvedValue({ data: profile, error: null });
        (getCurrentWohnungenCount as jest.Mock).mockResolvedValue(1);

        const result = await getUserProfileForSettings();

        if ('error' in result) throw new Error(result.error);

        expect(getPlanDetails).not.toHaveBeenCalled();
        expect(result.storageLimit).toBe(0);
    });

    it('should keep a storage limit of 0 from the plan instead of treating it as unknown', async () => {
        mockSingle.mockResolvedValue({
            data: { id: 'user-1', stripe_price_id: 'price_123', stripe_subscription_status: 'active' },
            error: null
        });
        (getCurrentWohnungenCount as jest.Mock).mockResolvedValue(1);
        (getPlanDetails as jest.Mock).mockResolvedValue({ name: 'Basic', storageLimit: 0 });

        const result = await getUserProfileForSettings();

        if ('error' in result) throw new Error(result.error);

        expect(result.storageLimit).toBe(0);
    });

    it('should tolerate a null options argument from the client', async () => {
        (getCurrentWohnungenCount as jest.Mock).mockResolvedValue(1);
        (getPlanDetails as jest.Mock).mockResolvedValue(null);

        const result = await getUserProfileForSettings(null as any);

        expect('error' in result).toBe(false);
        expect(mockRpc).not.toHaveBeenCalled();
    });

    it('should not query the storage statistics unless requested', async () => {
        (getCurrentWohnungenCount as jest.Mock).mockResolvedValue(1);
        (getPlanDetails as jest.Mock).mockResolvedValue(null);

        const result = await getUserProfileForSettings();

        if ('error' in result) throw new Error(result.error);

        expect(mockRpc).not.toHaveBeenCalled();
        expect(result.storage).toBeUndefined();
    });

    it('should keep returning the profile if the plan lookup fails', async () => {
        mockSingle.mockResolvedValue({
            data: { id: 'user-1', stripe_price_id: 'price_123', stripe_subscription_status: 'active' },
            error: null
        });
        (getCurrentWohnungenCount as jest.Mock).mockResolvedValue(1);
        (getPlanDetails as jest.Mock).mockRejectedValue(new Error('stripe down'));
        const consoleSpy = jest.spyOn(console, 'error').mockImplementation(() => {});

        const result = await getUserProfileForSettings({ includeStorage: true });
        consoleSpy.mockRestore();

        if ('error' in result) throw new Error(result.error);

        expect(result.activePlan).toBeNull();
        expect(result.hasActiveSubscription).toBe(false);
        // A failed plan lookup means the limit is unknown, not "no storage included"
        expect(result.storageLimit).toBeUndefined();
        expect(result.storage).toEqual({ usedBytes: 0, documentCount: 0 });
    });

    it('should return error if not authenticated', async () => {
        mockSupabase.auth.getUser.mockResolvedValue({ data: { user: null }, error: { message: 'No auth' } });

        const result = await getUserProfileForSettings();

        expect('error' in result).toBe(true);
        if('error' in result) expect(result.error).toBe('Not authenticated');
    });
  });

  describe('Abo der Organisation', () => {
      it('ignores the Stripe columns of the profile', async () => {
          mockSingle.mockResolvedValue({ data: { id: 'user-1', stripe_customer_id: 'cus_alt', stripe_price_id: 'price_alt', stripe_subscription_status: 'active' }, error: null });
          mockAboRpc.mockResolvedValue({ data: [{ organisation_id: 'org-1', stripe_subscription_status: 'inactive', stripe_price_id: null, darf_ansehen: false, darf_verwalten: false }], error: null });
          (getCurrentWohnungenCount as jest.Mock).mockResolvedValue(0);

          const result = await getUserProfileForSettings();

          if ('error' in result) throw new Error(result.error);
          expect(result.stripe_customer_id).toBeNull();
          expect(result.stripe_subscription_status).toBe('inactive');
          expect(result.darf_ansehen).toBe(false);
          expect(result.hasActiveSubscription).toBe(false);
          expect(mockKennungen).not.toHaveBeenCalled();
      });

      it('returns an error instead of a profile when the subscription cannot be read', async () => {
          mockAboRpc.mockResolvedValue({ data: null, error: { message: 'timeout' } });
          const consoleSpy = jest.spyOn(console, 'error').mockImplementation(() => {});

          const result = await getUserProfileForSettings();
          consoleSpy.mockRestore();

          expect('error' in result).toBe(true);
      });
  });

  describe('getBillingAddress', () => {
      it('should return billing address', async () => {
          const result = await getBillingAddress('cus_123');

          if ('error' in result) throw new Error(result.error);

          expect(result.name).toBe('John Doe');
          expect(result.address.city).toBe('Berlin');
      });

      it('should return mocked billing data when the secret key is missing in tests', async () => {
          delete process.env.STRIPE_SECRET_KEY;
          const result = await getBillingAddress('cus_123');

          expect('error' in result).toBe(false);
          if ('error' in result) throw new Error(result.error);
          expect(result.companyName).toBe('Muster GmbH');
      });
  });

  describe('updateBillingAddress', () => {
      it('should update address successfully', async () => {
          const result = await updateBillingAddress('cus_123', {
              name: 'New Name',
              address: {
                  line1: 'New St',
                  city: 'New City',
                  postal_code: '12345',
                  country: 'DE'
              }
          });

          expect(mockStripeCustomersUpdate).toHaveBeenCalledWith('cus_123', expect.objectContaining({
              name: 'New Name'
          }));
          expect(result.success).toBe(true);
      });
  });

  describe('createSetupIntent', () => {
      it('should create setup intent', async () => {
          const result = await createSetupIntent('cus_123');

          if ('error' in result) throw new Error(result.error);

          expect(result.clientSecret).toBe('seti_secret_123');
      });
  });
});
