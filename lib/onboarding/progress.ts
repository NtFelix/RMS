import type { SetupData } from "./setup";

/** Questions of the quick start, in order. */
export const QUICK_START_STEPS = ["absender", "haus", "wohnung", "mieter", "kosten"] as const;
export type QuickStartStep = (typeof QUICK_START_STEPS)[number];

export const STEP_LABELS: Record<QuickStartStep, string> = {
  absender: "Absender",
  haus: "Haus",
  wohnung: "Wohnung",
  mieter: "Mieter",
  kosten: "Kosten",
};

/**
 * What already exists on the way to the first settlement, read from the stored data (GET /api/user/onboarding). House,
 * apartment and tenant belong together: the tenant lives in this apartment, the apartment is in this house.
 */
export interface OnboardingProgress {
  /** May the user create all four records? Without it the quick start only asks for the sender. */
  canCreate: boolean;
  haus: { id: string; name: string; strasse: string | null; plz: string | null; ort: string | null; groesse: number | null } | null;
  wohnung: { id: string; name: string; groesse: number; miete: number } | null;
  mieter: {
    id: string;
    vorname: string;
    nachname: string;
    einzug: string | null;
    auszug: string | null;
    vorauszahlungen: { amount: string; date: string }[];
  } | null;
  /** Does any settlement exist? */
  hatAbrechnung: boolean;
  /** Summed area of all apartments of the house: the settlement uses it if the house has no area of its own. */
  wohnungsflaeche: number;
  /** Tenants of the apartment, former ones included. With more than one the preview cannot know the shares. */
  mieterInWohnung: number;
}

/** Everything the onboarding needs to know about the user; `progress` is missing once it is completed. */
export interface OnboardingStatus {
  setup: SetupData;
  completed: boolean;
  progress: OnboardingProgress | null;
}

function isSenderDone({ setup, progress }: OnboardingStatus): boolean {
  if (!setup.setupCompleted || !setup.firstName || !setup.lastName) return false;
  // The address is optional. Whoever has gone on to the house has answered the question
  return setup.stripeCustomerId === null || Boolean(setup.billingAddress?.address.line1) || Boolean(progress?.haus);
}

export function isStepDone(status: OnboardingStatus, step: QuickStartStep): boolean {
  const { progress } = status;
  switch (step) {
    case "absender":
      return isSenderDone(status);
    case "haus":
      return Boolean(progress?.haus);
    case "wohnung":
      return Boolean(progress?.wohnung);
    case "mieter":
      return Boolean(progress?.mieter);
    case "kosten":
      return Boolean(progress?.hatAbrechnung);
  }
}

/** Steps this user can answer: without the rights to create the records only the sender. */
export function availableSteps(status: OnboardingStatus): QuickStartStep[] {
  return status.progress?.canCreate ? [...QUICK_START_STEPS] : ["absender"];
}

/**
 * The first open question after `after` (without it: of all), or null if there is none. Steps in `pending` are answered
 * and being saved.
 */
export function nextOpenStep(
  status: OnboardingStatus,
  after?: QuickStartStep,
  pending: readonly QuickStartStep[] = [],
): QuickStartStep | null {
  const steps = availableSteps(status);
  const start = after ? steps.indexOf(after) + 1 : 0;
  return steps.slice(start).find((step) => !isStepDone(status, step) && !pending.includes(step)) ?? null;
}
