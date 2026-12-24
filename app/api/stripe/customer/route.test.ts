/**
 * @jest-environment node
 */

/**
 * GET /api/stripe/customer: 404 only when there is no Stripe customer. A failed read is a 500, so
 * that the settlement export can tell "no address stored" from "address could not be read".
 */

import { GET } from './route';

const mockRetrieve = jest.fn();
const mockMaybeSingle = jest.fn();

jest.mock('stripe', () => {
  const StripeMock = jest.fn().mockImplementation(() => ({ customers: { retrieve: mockRetrieve } }));
  return Object.assign(StripeMock, { errors: { StripeError: class StripeError extends Error {} } });
});

jest.mock('@/lib/test-utils', () => ({ isTestEnv: () => false, isStripeMocked: () => false }));

jest.mock('@/lib/supabase-server', () => ({
  createSupabaseServerClient: async () => ({
    auth: { getUser: async () => ({ data: { user: { id: 'user-1' } }, error: null }) },
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: mockMaybeSingle }) }) }),
  }),
}));

describe('GET /api/stripe/customer', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(console, 'error').mockImplementation(() => {});
    mockMaybeSingle.mockResolvedValue({ data: { stripe_customer_id: 'cus_1' }, error: null });
  });

  afterEach(() => jest.restoreAllMocks());

  it('returns the address of the customer', async () => {
    const address = { line1: 'Musterstraße 1', line2: null, city: 'Musterstadt', state: null, postal_code: '12345', country: 'DE' };
    mockRetrieve.mockResolvedValue({ id: 'cus_1', address });
    const response = await GET();
    expect(response.status).toBe(200);
    expect((await response.json()).customer.address).toEqual(address);
  });

  it.each([
    ['no profile', null],
    ['a profile without a customer', { stripe_customer_id: null }],
  ])('returns 404 for %s', async (_fall, data) => {
    mockMaybeSingle.mockResolvedValue({ data, error: null });
    expect((await GET()).status).toBe(404);
    expect(mockRetrieve).not.toHaveBeenCalled();
  });

  it('returns 404 for a deleted customer', async () => {
    mockRetrieve.mockResolvedValue({ id: 'cus_1', deleted: true });
    expect((await GET()).status).toBe(404);
  });

  it('returns 500 when the profile could not be read', async () => {
    mockMaybeSingle.mockResolvedValue({ data: null, error: { message: 'timeout' } });
    expect((await GET()).status).toBe(500);
  });

  it('returns 500 when Stripe fails', async () => {
    mockRetrieve.mockRejectedValue(new Error('Stripe down'));
    expect((await GET()).status).toBe(500);
  });
});
