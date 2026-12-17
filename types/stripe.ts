import { Stripe } from 'stripe';
import type { PlanStatus } from '@/lib/stripe-plan-status';

export interface StripePlan {
  id: string;
  name: string;
  productName: string;
  price: number;
  priceId: string;
  interval: Stripe.Price.Recurring.Interval | null;
  interval_count: number | null;
  currency: string;
  limit_wohnungen: number | null;
  storage_limit: number; // Storage limit in bytes, 0 means no storage access
  features: string[];
  mostPopular?: boolean;
  description: string;
  position?: number;
  /** Aus Product-Metadata `status`; fehlt der Schlüssel, gilt `active`. */
  status: PlanStatus;
  metadata?: Record<string, string>;
}
