/**
 * @jest-environment node
 */

/**
 * GET /api/stripe/customer: 404 only when there is no Stripe customer. A failed read is a 500, so
 * that the settlement export can tell "no address stored" from "address could not be read".
 */

import Stripe from 'stripe';
import { GET } from './route';

const mockRetrieve = jest.fn();
const mockMaybeSingle = jest.fn();
const mockGetUser = jest.fn();
const mockRpc = jest.fn();

jest.mock('stripe', () => {
  const StripeMock = jest.fn().mockImplementation(() => ({ customers: { retrieve: mockRetrieve } }));
  return Object.assign(StripeMock, {
    errors: {
      StripeError: class StripeError extends Error {
        constructor(raw: { message?: string } = {}) {
          super(raw.message);
        }
      },
    },
  });
});

jest.mock('@/lib/test-utils', () => ({ isTestEnv: () => false, isStripeMocked: () => false }));

jest.mock('@/lib/supabase-server', () => ({
  createSupabaseServerClient: async () => ({
    auth: { getUser: mockGetUser },
    rpc: mockRpc,
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: mockMaybeSingle }) }) }),
  }),
}));

describe('GET /api/stripe/customer', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(console, 'error').mockImplementation(() => {});
    mockGetUser.mockResolvedValue({ data: { user: { id: 'user-1' } }, error: null });
    mockMaybeSingle.mockResolvedValue({ data: { stripe_customer_id: 'cus_1' }, error: null });
    mockRpc.mockResolvedValue({ data: [{ organisation_id: 'org-1', darf_ansehen: true, darf_verwalten: false }], error: null });
  });

  afterEach(() => jest.restoreAllMocks());

  it('returns 401 with no-cache headers when unauthenticated', async () => {
    mockGetUser.mockResolvedValue({ data: { user: null }, error: null });
    const response = await GET();
    expect(response.status).toBe(401);
    expect(response.headers.get('Cache-Control')).toContain('no-store');
    expect(mockMaybeSingle).not.toHaveBeenCalled();
  });

  it('returns the address of the customer', async () => {
    const address = { line1: 'Musterstraße 1', line2: null, city: 'Musterstadt', state: null, postal_code: '12345', country: 'DE' };
    mockRetrieve.mockResolvedValue({ id: 'cus_1', address });
    const response = await GET();
    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toContain('no-store');
    expect((await response.json()).customer.address).toEqual(address);
  });

  it.each([
    ['no subscription row', null],
    ['a subscription without a customer', { stripe_customer_id: null }],
  ])('returns 404 for %s', async (_fall, data) => {
    mockMaybeSingle.mockResolvedValue({ data, error: null });
    const response = await GET();
    expect(response.status).toBe(404);
    expect(response.headers.get('Cache-Control')).toContain('no-store');
    expect(mockRetrieve).not.toHaveBeenCalled();
  });

  it('returns 404 for a deleted customer', async () => {
    mockRetrieve.mockResolvedValue({ id: 'cus_1', deleted: true });
    expect((await GET()).status).toBe(404);
  });

  it('returns 403 without the right to view billing data', async () => {
    mockRpc.mockResolvedValue({ data: [{ organisation_id: 'org-1', darf_ansehen: false, darf_verwalten: false }], error: null });
    const response = await GET();
    expect(response.status).toBe(403);
    expect(mockMaybeSingle).not.toHaveBeenCalled();
    expect(mockRetrieve).not.toHaveBeenCalled();
  });

  it('returns 500 when the permission could not be read', async () => {
    mockRpc.mockResolvedValue({ data: null, error: { message: 'timeout' } });
    expect((await GET()).status).toBe(500);
    expect(mockRetrieve).not.toHaveBeenCalled();
  });

  it('returns 500 when the subscription row could not be read', async () => {
    mockMaybeSingle.mockResolvedValue({ data: null, error: { message: 'timeout' } });
    const response = await GET();
    expect(response.status).toBe(500);
    expect(response.headers.get('Cache-Control')).toContain('no-store');
  });

  it('returns 500 with a generic message when Stripe fails', async () => {
    mockRetrieve.mockRejectedValue(new Stripe.errors.StripeError({ message: 'No such customer: cus_secret_123', type: 'invalid_request_error' }));
    const response = await GET();
    expect(response.status).toBe(500);
    expect(response.headers.get('Cache-Control')).toContain('no-store');
    expect(await response.json()).toEqual({ error: 'Failed to fetch customer data' });
  });
});
