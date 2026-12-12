/**
 * @jest-environment node
 */

/**
 * Tests of GET /api/stripe/plans: every plan carries the normalised `status` of its Stripe product
 * (active | demo | paused). A missing key means active; unknown values fail closed to paused.
 * Stripe is a mock; products and prices are synthetic.
 */

import { GET } from './route';

const mockPricesList = jest.fn();

jest.mock('stripe', () => {
  const StripeMock = jest.fn().mockImplementation(() => ({ prices: { list: mockPricesList } }));
  return Object.assign(StripeMock, { errors: { StripeError: class StripeError extends Error {} } });
});

jest.mock('@/lib/posthog-logger', () => ({ posthogLogger: { error: jest.fn() } }));

function price(id: string, productMetadata: Record<string, string>, position: string) {
  return {
    id,
    nickname: null,
    unit_amount: 1000,
    currency: 'eur',
    recurring: { interval: 'month', interval_count: 1 },
    metadata: {},
    product: { name: `Produkt ${id}`, description: null, metadata: { position, ...productMetadata } },
  };
}

describe('GET /api/stripe/plans status', () => {
  const originalKey = process.env.STRIPE_SECRET_KEY;

  beforeEach(() => {
    process.env.STRIPE_SECRET_KEY = 'sk_test_dummy';
  });

  afterAll(() => {
    if (originalKey === undefined) delete process.env.STRIPE_SECRET_KEY;
    else process.env.STRIPE_SECRET_KEY = originalKey;
  });

  it('returns the normalised product status per plan', async () => {
    mockPricesList.mockResolvedValue({
      data: [
        price('p_active', { status: 'active' }, '1'),
        price('p_default', {}, '2'),
        price('p_demo', { status: ' Demo ' }, '3'),
        price('p_paused', { status: 'paused' }, '4'),
        price('p_typo', { status: 'actve' }, '5'),
      ],
    });

    const response = await GET();
    const plans = await response.json();

    expect(plans.map((p: { id: string; status: string }) => [p.id, p.status])).toEqual([
      ['p_active', 'active'],
      ['p_default', 'active'],
      ['p_demo', 'demo'],
      ['p_paused', 'paused'],
      ['p_typo', 'paused'],
    ]);
  });
});
