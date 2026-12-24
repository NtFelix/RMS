import type { OnboardingProgress, OnboardingStatus } from "./progress";

export const LEER: OnboardingProgress = {
  canCreate: true,
  haus: null,
  wohnung: null,
  mieter: null,
  hatAbrechnung: false,
  wohnungsflaeche: 0,
  mieterInWohnung: 0,
};

export const HAUS: OnboardingProgress["haus"] = {
  id: "haus-1", name: "Musterweg 1", strasse: "Musterweg 1", plz: "01234", ort: "Musterstadt", groesse: 144,
};
export const WOHNUNG: OnboardingProgress["wohnung"] = { id: "wohnung-1", name: "EG links", groesse: 72, miete: 850 };
export const MIETER: OnboardingProgress["mieter"] = {
  id: "mieter-1", vorname: "Alex", nachname: "Beispiel", einzug: "2024-01-01", auszug: null,
  vorauszahlungen: [{ amount: "60", date: "2024-01-01" }],
};

export function statusMit(progress: Partial<OnboardingProgress> | null = {}, setup: Partial<OnboardingStatus["setup"]> = {}): OnboardingStatus {
  return {
    setup: {
      setupCompleted: true,
      stripeCustomerId: "cus_test",
      firstName: "Maria",
      lastName: "Mustermann",
      billingAddress: { address: { line1: "Beispielallee 5", postal_code: "12345", city: "Musterstadt", country: "DE" } },
      ...setup,
    },
    completed: false,
    progress: progress && { ...LEER, ...progress },
  };
}
