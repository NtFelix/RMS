import Stripe from 'stripe';
import { STRIPE_CONFIG } from './constants/stripe';
import { isTestEnv, isStripeMocked } from './test-utils';
import { cacheLife, cacheTag } from 'next/cache';

/**
 * Values that indicate no storage is included in the plan.
 * These are treated as 0 bytes (no storage access).
 */
const NO_STORAGE_VALUES = [
  'nicht enthalten',
  'false',
  'no',
  'none',
  '0',
  '-',
];

/**
 * Parses a storage size string (e.g., "1 GB", "10 GB", "1 TB") into bytes.
 * Returns 0 if no storage limit is set or value indicates no storage.
 * Returns the parsed bytes if valid storage string.
 */
export function parseStorageString(storageString: string | undefined | null): number {
  // No metadata = no storage access
  if (!storageString || typeof storageString !== 'string') {
    return 0;
  }

  const trimmed = storageString.trim().toLowerCase();

  // Check for values that explicitly indicate no storage
  if (NO_STORAGE_VALUES.includes(trimmed)) {
    return 0;
  }

  const match = storageString.trim().match(/^([\d.]+)\s*(B|KB|MB|GB|TB)$/i);
  if (!match) {
    // Invalid format = no storage access
    return 0;
  }

  const value = parseFloat(match[1]);
  const unit = match[2].toUpperCase();

  if (isNaN(value) || value < 0) {
    return 0;
  }

  const multipliers: Record<string, number> = {
    'B': 1,
    'KB': 1024,
    'MB': 1024 * 1024,
    'GB': 1024 * 1024 * 1024,
    'TB': 1024 * 1024 * 1024 * 1024,
  };

  return Math.round(value * multipliers[unit]);
}

export interface PlanDetails {
  priceId: string;
  name: string;
  productName: string;
  description: string | null;
  price: number | null;
  currency: string;
  interval: string | null;
  interval_count: number | null;
  features: string[];
  limit_wohnungen: number | null;
  storageLimit: number; // bytes, 0 for no storage
}

// Plan details are cached with `use cache` (Cache Components). They contain no user data: the key is the price id
// (plus build id and function id); the Stripe secret is read inside and is not part of the key. The project runs as
// `output: 'standalone'` (self-hosted Node, see Dockerfile), where the default in-memory cache handler keeps entries
// across requests (per instance, like the former Map) and lets concurrent misses for the same key wait for one fill.
// Thrown errors are not cached. Each caller receives its own deserialized copy, so callers cannot mutate the entry.
// Not used for anything user-specific (see Welle 3 plan: no `use cache` on auth, permission or tenant data).
// To drop entries early (e.g. from a future Stripe webhook route): revalidateTag(PLAN_CACHE_TAG, 'max').
export const PLAN_CACHE_TAG = 'stripe-plan';
const planCacheTag = (priceId: string) => `${PLAN_CACHE_TAG}:${priceId}`;

/** Lifetimes as before: found plans 1 hour, unknown prices (negative cache) 1 minute. */
const PLAN_CACHE_LIFE = { stale: 300, revalidate: 3600, expire: 3600 };
const NOT_FOUND_CACHE_LIFE = { stale: 30, revalidate: 60, expire: 60 };

async function getCachedPlanDetails(priceId: string): Promise<PlanDetails | null> {
  'use cache';
  cacheTag(PLAN_CACHE_TAG, planCacheTag(priceId));
  const data = await fetchPlanDetails(priceId);
  cacheLife(data ? PLAN_CACHE_LIFE : NOT_FOUND_CACHE_LIFE);
  return data;
}

export async function getPlanDetails(priceId: string): Promise<PlanDetails | null> {
  if (isStripeMocked() || (isTestEnv() && (priceId?.includes('mock') ?? false))) {
    if (isTestEnv()) {
      console.warn(`STRIPE_SECRET_KEY is not set or mock ID detected (${priceId}), using mock plan details`);
      return {
        priceId: priceId,
        name: 'Test Plan',
        productName: 'Test Product',
        description: 'Mock plan for testing',
        price: 0,
        currency: 'eur',
        interval: 'month',
        interval_count: 1,
        features: [],
        limit_wohnungen: 100,
        storageLimit: 1024 * 1024 * 1024,
      };
    }
    throw new Error('STRIPE_SECRET_KEY is not set');
  }

  // Mock responses above are intentionally never cached
  return getCachedPlanDetails(priceId);
}

async function fetchPlanDetails(priceId: string): Promise<PlanDetails | null> {
  const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, STRIPE_CONFIG);

  try {
    const price = await stripe.prices.retrieve(priceId, {
      expand: ['product'],
    });

    if (!price || !price.product || typeof price.product === 'string') {
      // Check if product is not a string, meaning it's an expanded Product object
      throw new Error('Price or product not found or product not expanded');
    }

    const product = price.product as Stripe.Product; // Type assertion

    let limitWohnungenValue: number | null = null;
    const limitWohnungenString = price.metadata.limit_wohnungen || product.metadata.limit_wohnungen;
    if (limitWohnungenString) {
      const parsedLimit = parseInt(limitWohnungenString, 10);
      if (!isNaN(parsedLimit)) {
        limitWohnungenValue = parsedLimit;
      }
    }

    // Parse storage limit from feat_storage metadata
    const featStorageString = price.metadata.feat_storage || product.metadata.feat_storage;
    const storageLimitValue = parseStorageString(featStorageString);

    let featuresArray: string[] = [];
    const featuresString = price.metadata.features || product.metadata.features;
    if (featuresString && typeof featuresString === 'string') {
      featuresArray = featuresString.split(',').map(f => f.trim()).filter(f => f); // filter empty strings
    }

    const planDetails: PlanDetails = {
      priceId: price.id,
      name: price.nickname || product.name,
      productName: product.name,
      description: product.description,
      price: price.unit_amount,
      currency: price.currency,
      interval: price.recurring?.interval || null,
      interval_count: price.recurring?.interval_count || null,
      features: featuresArray, // Now a string[]
      limit_wohnungen: limitWohnungenValue, // Now a number or null
      storageLimit: storageLimitValue, // Storage limit in bytes or null for unlimited
    };

    return planDetails;
  } catch (error) {
    console.error('Error fetching plan details from Stripe:', error);
    // Handle specific Stripe errors if needed, e.g., 'resource_missing'
    if (error instanceof Stripe.errors.StripeError && error.code === 'resource_missing') {
      return null; // Or throw a custom error indicating priceId not found
    }
    throw error; // Re-throw other errors
  }
}
