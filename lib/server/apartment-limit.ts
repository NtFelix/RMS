import { fetchUserProfile } from "@/lib/data-fetching";
import { getPlanDetails } from "@/lib/stripe-server";

export type ApartmentLimitReason = "trial" | "subscription" | "none";

export interface ApartmentLimitState {
  /** Whether the plan allows adding apartments at all (active subscription or trial). */
  userIsEligibleToAdd: boolean;
  /** Highest number of apartments the plan allows; Infinity without a limit. */
  apartmentLimit: number;
  limitReason: ApartmentLimitReason;
}

const NO_PLAN: ApartmentLimitState = { userIsEligibleToAdd: false, apartmentLimit: 0, limitReason: "none" };

/**
 * Plan limit for new apartments, from the profile's Stripe state. Shared by the apartments page and the house detail,
 * so both disable "Wohnung hinzufügen" for the same reasons. The count of existing apartments is the caller's (it
 * depends on the object scope of the page).
 */
export async function getApartmentLimitState(): Promise<ApartmentLimitState> {
  const userProfile = await fetchUserProfile();
  if (!userProfile) return NO_PLAN;

  const isTrial = userProfile.stripe_subscription_status === "trialing";
  const isPaidActiveSub = userProfile.stripe_subscription_status === "active" && !!userProfile.stripe_price_id;

  if (isTrial) {
    let apartmentLimit: number = 5;
    let limitReason: ApartmentLimitReason = "trial";
    if (isPaidActiveSub && userProfile.stripe_price_id) {
      try {
        const planDetails = await getPlanDetails(userProfile.stripe_price_id);
        if (planDetails) {
          if (planDetails.limit_wohnungen === null) apartmentLimit = Infinity;
          else if (typeof planDetails.limit_wohnungen === "number" && planDetails.limit_wohnungen > apartmentLimit) {
            apartmentLimit = planDetails.limit_wohnungen;
          }
          if (apartmentLimit !== 5 || planDetails.limit_wohnungen === null) limitReason = "subscription";
        }
      } catch (error) {
        console.error("getApartmentLimitState: Error fetching plan details for active sub during trial:", error);
      }
    }
    return { userIsEligibleToAdd: true, apartmentLimit, limitReason };
  }

  if (isPaidActiveSub && userProfile.stripe_price_id) {
    try {
      const planDetails = await getPlanDetails(userProfile.stripe_price_id);
      if (!planDetails) return NO_PLAN;
      if (planDetails.limit_wohnungen === null) {
        return { userIsEligibleToAdd: true, apartmentLimit: Infinity, limitReason: "subscription" };
      }
      if (typeof planDetails.limit_wohnungen === "number" && planDetails.limit_wohnungen > 0) {
        return { userIsEligibleToAdd: true, apartmentLimit: planDetails.limit_wohnungen, limitReason: "subscription" };
      }
      return NO_PLAN;
    } catch (error) {
      console.error("getApartmentLimitState: Error fetching plan details:", error);
      return NO_PLAN;
    }
  }

  return NO_PLAN;
}

/** Why "Wohnung hinzufügen" is disabled; empty string when it is enabled. Same wording as on the apartments page. */
export function apartmentAddBlockedReason({
  canCreate,
  apartmentCount,
  limit,
}: {
  canCreate: boolean;
  apartmentCount: number;
  limit: ApartmentLimitState;
}): string {
  if (!canCreate) return "Keine Berechtigung zum Erstellen";
  if (!limit.userIsEligibleToAdd) {
    return "Ein aktives Abonnement oder eine gültige Testphase ist erforderlich, um Wohnungen hinzuzufügen.";
  }
  if (limit.apartmentLimit !== Infinity && apartmentCount >= limit.apartmentLimit) {
    if (limit.limitReason === "trial") {
      return `Maximale Anzahl an Wohnungen (${limit.apartmentLimit}) für Ihre Testphase erreicht.`;
    }
    if (limit.limitReason === "subscription") {
      return `Sie haben die maximale Anzahl an Wohnungen (${limit.apartmentLimit}) für Ihr aktuelles Abonnement erreicht.`;
    }
    return "Das Wohnungslimit ist erreicht.";
  }
  return "";
}
