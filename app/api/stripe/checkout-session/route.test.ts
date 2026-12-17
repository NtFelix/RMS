/**
 * @jest-environment node
 */

/**
 * Tests of POST /api/stripe/checkout-session: the checkout may only be started for plans whose
 * Stripe product has `status: active` (or no status key). Preview, paused and inactive plans are refused on the
 * server, so the greyed-out buttons on the pricing page are not the only protection.
 * Stripe and Supabase are mocks; ids are synthetic.
 */

import { POST } from './route';

const mockRetrieve = jest.fn();
const mockSessionCreate = jest.fn();

jest.mock('stripe', () =>
  jest.fn().mockImplementation(() => ({
    prices: { retrieve: mockRetrieve },
    checkout: { sessions: { create: mockSessionCreate } },
  }))
);

jest.mock('@/lib/supabase-server', () => ({
  createSupabaseServerClient: jest.fn(async () => ({
    auth: {
      getUser: async () => ({ data: { user: { id: 'user-1', email: 'user@example.test' } } }),
    },
    from: () => {
      const chain: Record<string, unknown> = {};
      chain.select = () => chain;
      chain.eq = () => chain;
      chain.single = async () => ({ data: null, error: { code: 'PGRST116' } });
      return chain;
    },
  })),
}));

jest.mock('@/lib/logging-middleware', () => ({ logApiRoute: jest.fn() }));

const PRICE_ID = 'price_test_123';

function request() {
  // Plain object instead of `new Request(...)`: the jest request polyfill has no json().
  return {
    headers: new Headers({ origin: 'http://localhost:3000' }),
    json: async () => ({ priceId: PRICE_ID }),
  } as unknown as Request;
}

function price(metadata: Record<string, string> | undefined, overrides: Record<string, unknown> = {}) {
  return {
    id: PRICE_ID,
    active: true,
    unit_amount: 1000,
    product: metadata === undefined ? 'prod_string_only' : { id: 'prod_1', metadata },
    ...overrides,
  };
}

describe('POST /api/stripe/checkout-session plan status guard', () => {
  const originalKey = process.env.STRIPE_SECRET_KEY;

  beforeEach(() => {
    jest.clearAllMocks();
    process.env.STRIPE_SECRET_KEY = 'sk_test_dummy';
    mockSessionCreate.mockResolvedValue({ id: 'cs_1', url: 'https://checkout.example.test/cs_1' });
  });

  afterAll(() => {
    if (originalKey === undefined) delete process.env.STRIPE_SECRET_KEY;
    else process.env.STRIPE_SECRET_KEY = originalKey;
  });

  it('retrieves the price with the expanded product', async () => {
    mockRetrieve.mockResolvedValue(price({}));
    await POST(request());
    expect(mockRetrieve).toHaveBeenCalledWith(PRICE_ID, { expand: ['product'] });
  });

  it.each([
    ['status active', { status: 'active' }],
    ['no status key (backwards compatible)', { feat_units: 'Bis zu 5' }],
  ])('creates a checkout session for a plan with %s', async (_label, metadata) => {
    mockRetrieve.mockResolvedValue(price(metadata));

    const response = await POST(request());

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ sessionId: 'cs_1', url: 'https://checkout.example.test/cs_1' });
    expect(mockSessionCreate).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['preview', { status: 'preview' }],
    ['paused', { status: 'paused' }],
    ['inactive', { status: 'inactive' }],
    ['old name demo', { status: 'demo' }],
    ['unknown value (typo)', { status: 'actve' }],
  ])('refuses a plan with status %s and creates no session', async (_label, metadata) => {
    mockRetrieve.mockResolvedValue(price(metadata));

    const response = await POST(request());
    const body = await response.json();

    expect(response.status).toBe(403);
    expect(body.code).toBe('plan_not_available');
    expect(mockSessionCreate).not.toHaveBeenCalled();
  });

  it('refuses an inactive price even if the product is active', async () => {
    mockRetrieve.mockResolvedValue(price({ status: 'active' }, { active: false }));

    const response = await POST(request());

    expect(response.status).toBe(403);
    expect(mockSessionCreate).not.toHaveBeenCalled();
  });

  it('fails closed when the product is missing or not expanded', async () => {
    mockRetrieve.mockResolvedValue(price(undefined));

    const response = await POST(request());

    expect(response.status).toBe(403);
    expect(mockSessionCreate).not.toHaveBeenCalled();
  });

  it('fails closed when the product was deleted', async () => {
    mockRetrieve.mockResolvedValue(price(undefined, { product: { id: 'prod_1', deleted: true } }));

    const response = await POST(request());

    expect(response.status).toBe(403);
    expect(mockSessionCreate).not.toHaveBeenCalled();
  });
});
