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
const mockRpc = jest.fn();
const mockKennungen = jest.fn();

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
    rpc: mockRpc,
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: mockKennungen }) }) }),
  })),
}));

jest.mock('@/lib/logging-middleware', () => ({ logApiRoute: jest.fn() }));

const PRICE_ID = 'price_test_123';

const ORG_ID = 'org-1';

function abo(overrides: Record<string, unknown> = {}) {
  return {
    data: [{
      organisation_id: ORG_ID,
      stripe_subscription_status: 'inactive',
      stripe_price_id: null,
      stripe_current_period_end: null,
      darf_ansehen: true,
      darf_verwalten: true,
      ...overrides,
    }],
    error: null,
  };
}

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
    mockRpc.mockResolvedValue(abo());
    mockKennungen.mockResolvedValue({ data: null, error: null });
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

describe('POST /api/stripe/checkout-session Abo der Organisation', () => {
  const originalKey = process.env.STRIPE_SECRET_KEY;

  beforeEach(() => {
    jest.clearAllMocks();
    process.env.STRIPE_SECRET_KEY = 'sk_test_dummy';
    mockRetrieve.mockResolvedValue(price({}));
    mockSessionCreate.mockResolvedValue({ id: 'cs_1', url: 'https://checkout.example.test/cs_1' });
    mockRpc.mockResolvedValue(abo());
    mockKennungen.mockResolvedValue({ data: null, error: null });
  });

  afterAll(() => {
    if (originalKey === undefined) delete process.env.STRIPE_SECRET_KEY;
    else process.env.STRIPE_SECRET_KEY = originalKey;
  });

  it.each([
    ['an employee', abo({ darf_ansehen: false, darf_verwalten: false })],
    ['an administrator, who may only view', abo({ darf_ansehen: true, darf_verwalten: false })],
    ['someone without a membership', { data: [], error: null }],
  ])('answers 403 to %s', async (_label, result) => {
    mockRpc.mockResolvedValue(result);

    const response = await POST(request());

    expect(response.status).toBe(403);
    expect(mockSessionCreate).not.toHaveBeenCalled();
  });

  it('creates no session when the subscription cannot be read', async () => {
    mockRpc.mockResolvedValue({ data: null, error: { message: 'timeout' } });

    const response = await POST(request());

    expect(response.status).toBe(500);
    expect(mockSessionCreate).not.toHaveBeenCalled();
  });

  it('sets userId and organisationId and grants the trial to a new organisation', async () => {
    await POST(request());

    expect(mockSessionCreate).toHaveBeenCalledWith(expect.objectContaining({
      metadata: { userId: 'user-1', organisationId: ORG_ID },
      customer_email: 'user@example.test',
      subscription_data: { metadata: { organisationId: ORG_ID }, trial_period_days: 14 },
    }));
  });

  it('uses the Stripe customer of the organisation and grants no second trial', async () => {
    mockRpc.mockResolvedValue(abo({ stripe_price_id: 'price_old', stripe_subscription_status: 'canceled' }));
    mockKennungen.mockResolvedValue({ data: { stripe_customer_id: 'cus_org', stripe_subscription_id: 'sub_org' }, error: null });

    await POST(request());

    const params = mockSessionCreate.mock.calls[0][0];
    expect(params.customer).toBe('cus_org');
    expect(params).not.toHaveProperty('customer_email');
    expect(params.subscription_data).toEqual({ metadata: { organisationId: ORG_ID } });
  });

  it('sets the organisationId on the subscription of a free plan, without a trial', async () => {
    mockRetrieve.mockResolvedValue(price({}, { unit_amount: 0 }));

    await POST(request());

    expect(mockSessionCreate.mock.calls[0][0].subscription_data).toEqual({ metadata: { organisationId: ORG_ID } });
  });

  it('answers 409 when the organisation already has this plan', async () => {
    mockRpc.mockResolvedValue(abo({ stripe_price_id: PRICE_ID, stripe_subscription_status: 'active' }));
    mockKennungen.mockResolvedValue({ data: { stripe_customer_id: 'cus_org', stripe_subscription_id: 'sub_org' }, error: null });

    const response = await POST(request());

    expect(response.status).toBe(409);
    expect(mockSessionCreate).not.toHaveBeenCalled();
  });
});
