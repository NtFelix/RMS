// types/supabase.ts
export interface Profile {
  id: string; // Or user_id, depending on your schema
  email?: string;
  // ... other existing profile fields
  stripe_customer_id?: string | null;
  stripe_subscription_id?: string | null;
  stripe_subscription_status?: string | null;
  stripe_price_id?: string | null;
  stripe_current_period_end?: string | null; // Or Date
  onboarding_completed?: boolean;
  setup_completed?: boolean;
  /** Nur im Client gesetzt (use-subscription-user): darf das Abo der aktiven Organisation verwalten */
  darf_verwalten?: boolean;
}

/** Zeile der RPC get_organisation_abo: Abo der Organisation, ohne Stripe-Kennungen */
export interface OrganisationAbo {
  organisation_id: string;
  stripe_subscription_status: string;
  stripe_price_id: string | null;
  stripe_current_period_end: string | null;
  stripe_cancel_at_period_end: boolean;
  darf_ansehen: boolean;
  darf_verwalten: boolean;
  /** Gesetzt, solange das Abo nach einem Inhaberwechsel noch auf den neuen Inhaber wartet. */
  inhaberwechsel_am?: string | null;
}
