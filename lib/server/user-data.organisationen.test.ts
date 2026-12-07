/** @jest-environment node */

/**
 * Welle 3.5: getSidebarUserData gibt die Organisationen (loadSidebarOrganisations) mit dem Client und Nutzer des Gates
 * weiter; für Gäste wird nichts geladen. Alle Daten sind synthetische Platzhalter.
 */

import type { SupabaseClient, User } from "@supabase/supabase-js";
import { loadSidebarOrganisations } from "@/lib/server/organisations";
import { getSidebarUserData } from "./user-data";

jest.mock("@/lib/stripe-server", () => ({ getPlanDetails: jest.fn() }));
jest.mock("@/lib/permissions-core", () => ({ evaluatePermission: jest.fn(async () => true) }));
jest.mock("@/lib/server/organisations", () => ({ loadSidebarOrganisations: jest.fn() }));

const mockLoad = loadSidebarOrganisations as jest.Mock;
const USER = { id: "user-1", email: "test@example.com", user_metadata: {} } as unknown as User;

function fakeSupabase() {
  const chain: Record<string, unknown> = {};
  chain.select = () => chain;
  chain.then = (resolve: (v: unknown) => unknown) => resolve({ count: 1, error: null });
  return { from: jest.fn(() => chain), rpc: jest.fn(async () => ({ data: null })) } as unknown as SupabaseClient;
}

beforeEach(() => jest.clearAllMocks());

describe("getSidebarUserData: Organisationen (Welle 3.5)", () => {
  it("lädt sie mit dem übergebenen Client und Nutzer und gibt sie weiter", async () => {
    const organisations = { organisations: [{ organisation_id: "org-a", owner_id: "x", rolle: "admin", name: "A" }], currentOrgId: "org-a" };
    mockLoad.mockResolvedValue(organisations);
    const supabase = fakeSupabase();

    const result = await getSidebarUserData(supabase, USER, { stripe_subscription_status: "active", stripe_price_id: null });

    expect(mockLoad).toHaveBeenCalledWith(supabase, USER);
    expect(result.organisations).toBe(organisations);
  });

  it("null (Laden gescheitert) wird durchgereicht, die übrigen Sidebar-Daten bleiben", async () => {
    mockLoad.mockResolvedValue(null);
    const result = await getSidebarUserData(fakeSupabase(), USER, { stripe_subscription_status: "active", stripe_price_id: null });
    expect(result.organisations).toBeNull();
    expect(result.apartmentCount).toBe(1);
  });

  it("Gast: nichts wird geladen", async () => {
    const result = await getSidebarUserData(fakeSupabase(), null);
    expect(mockLoad).not.toHaveBeenCalled();
    expect(result.organisations).toBeUndefined();
  });
});
