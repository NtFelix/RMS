/** Answer of GET /api/user/setup. */
export interface SetupData {
  setupCompleted: boolean;
  stripeCustomerId: string | null;
  firstName: string;
  lastName: string;
  billingAddress: {
    address: {
      line1?: string;
      line2?: string | null;
      city?: string;
      postal_code?: string;
      country?: string;
    };
  } | null;
}
