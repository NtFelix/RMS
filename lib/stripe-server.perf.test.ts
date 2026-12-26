/**
 * @jest-environment node
 */

// Mock Stripe before importing
jest.mock('stripe');

// Caching is done by `use cache` (Next runtime). Jest has no such runtime, so this checks that every Stripe lookup
// goes through the cached function with a lifetime, instead of counting Stripe calls.
jest.mock('next/cache', () => ({ cacheLife: jest.fn(), cacheTag: jest.fn() }));

import { getPlanDetails } from './stripe-server';
import { cacheLife, cacheTag } from 'next/cache';
import Stripe from 'stripe';

const mockStripe = Stripe as jest.MockedClass<typeof Stripe>;

describe('lib/stripe-server benchmark', () => {
  let originalEnv: NodeJS.ProcessEnv;
  let consoleErrorSpy: jest.SpyInstance;

  beforeAll(() => {
    // Suppress expected error logs in tests
    consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation();
  });

  afterAll(() => {
    consoleErrorSpy.mockRestore();
  });

  beforeEach(() => {
    originalEnv = process.env;
    jest.clearAllMocks();
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  it('runs each Stripe lookup inside the cached function (tag and lifetime set)', async () => {
    process.env = { ...originalEnv, STRIPE_SECRET_KEY: 'sk_test_123' };

    const mockPrice = {
      id: 'price_benchmark',
      nickname: 'Benchmark Plan',
      unit_amount: 1000,
      currency: 'eur',
      metadata: {},
      product: {
        id: 'prod_benchmark',
        name: 'Benchmark Plan',
        metadata: {}
      }
    };

    const retrieveMock = jest.fn().mockResolvedValue(mockPrice);

    const mockStripeInstance = {
      prices: {
        retrieve: retrieveMock
      }
    };

    mockStripe.mockImplementation(() => mockStripeInstance as any);

    // Use a unique ID to avoid interference from other tests
    const uniqueId = 'price_' + Date.now();

    await getPlanDetails(uniqueId);

    expect(retrieveMock).toHaveBeenCalledTimes(1);
    expect(cacheTag).toHaveBeenCalledWith('stripe-plan', `stripe-plan:${uniqueId}`);
    expect(cacheLife).toHaveBeenCalledWith({ stale: 300, revalidate: 3600, expire: 3600 });
  });
});
