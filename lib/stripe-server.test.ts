/**
 * @jest-environment node
 */

// Mock Stripe before importing
jest.mock('stripe');
// `use cache` has no runtime in Jest (the function runs every time); cacheLife/cacheTag are recorded instead
jest.mock('next/cache', () => ({ cacheLife: jest.fn(), cacheTag: jest.fn() }));

import { getPlanDetails, parseStorageString, PLAN_CACHE_TAG } from './stripe-server';
import { cacheLife, cacheTag } from 'next/cache';
import { STRIPE_API_VERSION } from './constants/stripe';
import Stripe from 'stripe';

const mockStripe = Stripe as jest.MockedClass<typeof Stripe>;

describe('lib/stripe-server', () => {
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

  describe('getPlanDetails', () => {
    it('should return mock plan details when STRIPE_SECRET_KEY is not set', async () => {
      process.env = { ...originalEnv, STRIPE_SECRET_KEY: undefined };

      const result = await getPlanDetails('price_123');
      expect(result).toEqual({
        priceId: 'price_123',
        name: 'Test Plan',
        productName: 'Test Product',
        description: 'Mock plan for testing',
        price: 0,
        currency: 'eur',
        interval: 'month',
        interval_count: 1,
        features: [],
        limit_wohnungen: 100,
        storageLimit: 1073741824,
      });
    });

    it('should retrieve plan details successfully', async () => {
      process.env = { ...originalEnv, STRIPE_SECRET_KEY: 'sk_test_123' };

      const mockPrice = {
        id: 'price_123',
        nickname: 'Premium Plan',
        unit_amount: 2999,
        currency: 'eur',
        metadata: {
          limit_wohnungen: '10',
          features: 'Feature 1, Feature 2, Feature 3'
        },
        product: {
          id: 'prod_123',
          name: 'Premium Plan',
          description: 'Premium subscription plan',
          metadata: {}
        }
      };

      const mockStripeInstance = {
        prices: {
          retrieve: jest.fn().mockResolvedValue(mockPrice)
        }
      };

      mockStripe.mockImplementation(() => mockStripeInstance as any);

      const result = await getPlanDetails('price_123');

      expect(mockStripe).toHaveBeenCalledWith('sk_test_123', {
        apiVersion: STRIPE_API_VERSION
      });
      expect(mockStripeInstance.prices.retrieve).toHaveBeenCalledWith('price_123', {
        expand: ['product']
      });

      expect(result).toEqual({
        priceId: 'price_123',
        name: 'Premium Plan',
        productName: 'Premium Plan',
        description: 'Premium subscription plan',
        price: 2999,
        currency: 'eur',
        interval: null,
        interval_count: null,
        features: ['Feature 1', 'Feature 2', 'Feature 3'],
        limit_wohnungen: 10,
        storageLimit: 0
      });
    });

    it('should handle Stripe API errors', async () => {
      process.env = { ...originalEnv, STRIPE_SECRET_KEY: 'sk_test_123' };

      const mockError = new Error('Price not found');
      const mockStripeInstance = {
        prices: {
          retrieve: jest.fn().mockRejectedValue(mockError)
        }
      };

      mockStripe.mockImplementation(() => mockStripeInstance as any);

      await expect(getPlanDetails('invalid_price')).rejects.toThrow('Price not found');
    });

    it('should pass correct parameters to Stripe API', async () => {
      process.env = { ...originalEnv, STRIPE_SECRET_KEY: 'sk_test_123' };

      const mockPrice = {
        id: 'price_456',
        nickname: 'Basic Plan',
        unit_amount: 1999,
        currency: 'eur',
        metadata: {},
        product: {
          id: 'prod_456',
          name: 'Basic Plan',
          metadata: {}
        }
      };

      const mockStripeInstance = {
        prices: {
          retrieve: jest.fn().mockResolvedValue(mockPrice)
        }
      };

      mockStripe.mockImplementation(() => mockStripeInstance as any);

      await getPlanDetails('price_456');

      expect(mockStripeInstance.prices.retrieve).toHaveBeenCalledWith('price_456', {
        expand: ['product']
      });
    });

    describe('caching (use cache)', () => {
      const mockPrice = {
        id: 'price_cache',
        nickname: 'Cached Plan',
        unit_amount: 1000,
        currency: 'eur',
        metadata: { features: 'A, B' },
        product: { id: 'prod_cache', name: 'Cached Plan', description: null, metadata: {} }
      };
      let retrieve: jest.Mock;
      let warnSpy: jest.SpyInstance | undefined;

      beforeEach(() => {
        process.env = { ...originalEnv, STRIPE_SECRET_KEY: 'sk_test_123' };
        retrieve = jest.fn().mockResolvedValue(mockPrice);
        mockStripe.mockImplementation(() => ({ prices: { retrieve } }) as any);
      });

      afterEach(() => {
        warnSpy?.mockRestore();
      });

      it('tags the entry with the shared tag and the price, and keeps found plans for one hour', async () => {
        await getPlanDetails('price_cache');

        expect(cacheTag).toHaveBeenCalledWith(PLAN_CACHE_TAG, `${PLAN_CACHE_TAG}:price_cache`);
        expect(cacheLife).toHaveBeenCalledTimes(1);
        expect(cacheLife).toHaveBeenCalledWith({ stale: 300, revalidate: 3600, expire: 3600 });
      });

      it('keeps not-found prices for one minute only (negative cache)', async () => {
        // StripeError is auto-mocked, so set the code on the instance directly
        const notFound = Object.assign(new (Stripe.errors.StripeError as any)({}), { code: 'resource_missing' });
        retrieve.mockRejectedValue(notFound);

        await expect(getPlanDetails('price_missing')).resolves.toBeNull();
        expect(cacheLife).toHaveBeenCalledWith({ stale: 30, revalidate: 60, expire: 60 });
      });

      it('sets no lifetime for failures (a thrown error is never cached)', async () => {
        retrieve.mockRejectedValueOnce(new Error('boom'));

        await expect(getPlanDetails('price_cache')).rejects.toThrow('boom');
        expect(cacheLife).not.toHaveBeenCalled();
      });

      it('does not route mock plan details through the cache', async () => {
        process.env = { ...originalEnv, STRIPE_SECRET_KEY: undefined };
        warnSpy = jest.spyOn(console, 'warn').mockImplementation();

        await getPlanDetails('price_cache');

        expect(cacheTag).not.toHaveBeenCalled();
        expect(cacheLife).not.toHaveBeenCalled();
        expect(retrieve).not.toHaveBeenCalled();
      });
    });

    it('should handle empty price ID', async () => {
      process.env = { ...originalEnv, STRIPE_SECRET_KEY: 'sk_test_123' };

      const mockStripeInstance = {
        prices: {
          retrieve: jest.fn().mockRejectedValue(new Error('Invalid price ID'))
        }
      };

      mockStripe.mockImplementation(() => mockStripeInstance as any);

      await expect(getPlanDetails('')).rejects.toThrow('Invalid price ID');
    });

    it('should handle null price ID', async () => {
      process.env = { ...originalEnv, STRIPE_SECRET_KEY: 'sk_test_123' };

      const mockStripeInstance = {
        prices: {
          retrieve: jest.fn().mockRejectedValue(new Error('Invalid price ID'))
        }
      };

      mockStripe.mockImplementation(() => mockStripeInstance as any);

      await expect(getPlanDetails(null as any)).rejects.toThrow('Invalid price ID');
    });
  });

  describe('parseStorageString', () => {
    it('should parse bytes correctly', () => {
      expect(parseStorageString('100 B')).toBe(100);
      expect(parseStorageString('1B')).toBe(1);
    });

    it('should parse kilobytes correctly', () => {
      expect(parseStorageString('1 KB')).toBe(1024);
      expect(parseStorageString('2KB')).toBe(2048);
    });

    it('should parse megabytes correctly', () => {
      expect(parseStorageString('1 MB')).toBe(1048576);
      expect(parseStorageString('100 MB')).toBe(104857600);
    });

    it('should parse gigabytes correctly', () => {
      expect(parseStorageString('1 GB')).toBe(1073741824);
      expect(parseStorageString('10 GB')).toBe(10737418240);
    });

    it('should parse terabytes correctly', () => {
      expect(parseStorageString('1 TB')).toBe(1099511627776);
    });

    it('should handle decimal values', () => {
      expect(parseStorageString('1.5 GB')).toBe(1610612736);
      expect(parseStorageString('0.5 MB')).toBe(524288);
    });

    it('should be case insensitive', () => {
      expect(parseStorageString('1 gb')).toBe(1073741824);
      expect(parseStorageString('1 Gb')).toBe(1073741824);
      expect(parseStorageString('1 GB')).toBe(1073741824);
    });

    it('should return 0 for missing/null/undefined values (no storage access)', () => {
      expect(parseStorageString('')).toBe(0);
      expect(parseStorageString(null)).toBe(0);
      expect(parseStorageString(undefined)).toBe(0);
    });

    it('should return 0 for invalid formats (no storage access)', () => {
      expect(parseStorageString('invalid')).toBe(0);
      expect(parseStorageString('100')).toBe(0);
      expect(parseStorageString('GB')).toBe(0);
    });

    it('should return 0 for "Nicht enthalten" and similar values', () => {
      expect(parseStorageString('Nicht enthalten')).toBe(0);
      expect(parseStorageString('nicht enthalten')).toBe(0);
      expect(parseStorageString('false')).toBe(0);
      expect(parseStorageString('no')).toBe(0);
      expect(parseStorageString('none')).toBe(0);
      expect(parseStorageString('-')).toBe(0);
      expect(parseStorageString('0')).toBe(0);
    });

    it('should return 0 for negative values', () => {
      expect(parseStorageString('-1 GB')).toBe(0);
    });
  });
});