/** @jest-environment node */

/**
 * Welle 3.3: getSidebarUserData startet die Plan-Abfrage (Stripe, kein Nutzerbezug) sofort, wenn das Profil schon
 * übergeben wird (Layout-Gate), statt erst nach Wohnungsanzahl, Organisation und Rechten. Ergebnis, Fallback bei
 * Fehlern und die Fälle ohne Plan bleiben gleich. Alle Daten sind synthetische Platzhalter.
 */

import type { SupabaseClient, User } from "@supabase/supabase-js";
import { getPlanDetails } from "@/lib/stripe-server";
import { getSidebarUserData } from "./user-data";

jest.mock("@/lib/stripe-server", () => ({ getPlanDetails: jest.fn() }));
jest.mock("@/lib/permissions-core", () => ({ evaluatePermission: jest.fn(async () => true) }));

const mockGetPlanDetails = getPlanDetails as jest.Mock;
const USER = { id: "user-1", email: "test@example.com", user_metadata: {} } as unknown as User;

/** Supabase-Fake, dessen Wohnungsanzahl erst auf Zuruf antwortet (so sieht man, was vorher schon gestartet wurde) */
function deferredSupabase(profileRow: unknown = null) {
  let releaseCount: () => void = () => {};
  const countGate = new Promise<void>((resolve) => {
    releaseCount = resolve;
  });
  const query = (table: string) => {
    const chain: Record<string, unknown> = {};
    for (const m of ["select", "eq"]) chain[m] = () => chain;
    chain.single = async () => ({ data: profileRow, error: null });
    chain.then = (resolve: (v: unknown) => unknown) =>
      table === "Wohnungen" ? countGate.then(() => resolve({ count: 2, error: null })) : resolve({ data: null, error: null });
    return chain;
  };
  const supabase = { from: jest.fn(query), rpc: jest.fn(async () => ({ data: null, error: null })) } as unknown as SupabaseClient;
  return { supabase, releaseCount };
}

const flush = () => new Promise((resolve) => setImmediate(resolve));

describe("getSidebarUserData: Plan-Abfrage parallel (Welle 3.3)", () => {
  beforeEach(() => {
    jest.resetAllMocks();
    jest.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => jest.restoreAllMocks());

  it("startet getPlanDetails, bevor die Wohnungsanzahl da ist, wenn das Profil übergeben wird", async () => {
    mockGetPlanDetails.mockResolvedValue({ limit_wohnungen: 20 });
    const { supabase, releaseCount } = deferredSupabase();

    const pending = getSidebarUserData(supabase, USER, { stripe_subscription_status: "active", stripe_price_id: "price_a" });
    await flush();
    expect(mockGetPlanDetails).toHaveBeenCalledWith("price_a"); // schon gestartet, Anzahl noch offen

    releaseCount();
    const result = await pending;
    expect(mockGetPlanDetails).toHaveBeenCalledTimes(1);
    expect(result.apartmentLimit).toBe(20);
    expect(result.apartmentCount).toBe(2);
  });

  it.each([
    ["active ohne Plan-Limit (unbegrenzt)", "active", { limit_wohnungen: null }, Infinity],
    ["trialing mit Plan-Limit", "trialing", { limit_wohnungen: 3 }, 5],
    ["trialing mit unbegrenztem Plan", "trialing", { limit_wohnungen: -1 }, Infinity],
    ["Preis nicht gefunden (null)", "active", null, 0],
  ] as const)("Limit wie bisher: %s", async (_name, status, plan, expected) => {
    mockGetPlanDetails.mockResolvedValue(plan);
    const { supabase, releaseCount } = deferredSupabase();
    releaseCount();
    const result = await getSidebarUserData(supabase, USER, { stripe_subscription_status: status, stripe_price_id: "price_a" });
    expect(result.apartmentLimit).toBe(expected);
  });

  it.each([
    ["active", 0],
    ["trialing", 5],
  ] as const)("Fehler der Plan-Abfrage (%s): gleicher Fallback und gleiche Logzeile, keine unbehandelte Ablehnung", async (status, expected) => {
    const error = new Error("stripe down");
    mockGetPlanDetails.mockRejectedValue(error);
    const { supabase, releaseCount } = deferredSupabase();
    const pending = getSidebarUserData(supabase, USER, { stripe_subscription_status: status, stripe_price_id: "price_a" });
    await flush(); // die Ablehnung ist da, bevor sie verarbeitet wird
    releaseCount();
    const result = await pending;
    expect(result.apartmentLimit).toBe(expected);
    expect(console.error).toHaveBeenCalledWith("[getSidebarUserData] Failed to fetch plan details:", error);
  });

  it("ein synchron werfender Plan-Lookup landet im selben Fallback", async () => {
    mockGetPlanDetails.mockImplementation(() => {
      throw new Error("sync");
    });
    const { supabase, releaseCount } = deferredSupabase();
    releaseCount();
    const result = await getSidebarUserData(supabase, USER, { stripe_subscription_status: "active", stripe_price_id: "price_a" });
    expect(result.apartmentLimit).toBe(0);
  });

  it.each([
    ["ohne Preis-ID (trialing)", { stripe_subscription_status: "trialing", stripe_price_id: null }, 5],
    ["ohne Preis-ID (active)", { stripe_subscription_status: "active", stripe_price_id: null }, null],
    ["gekündigt", { stripe_subscription_status: "canceled", stripe_price_id: "price_a" }, null],
  ] as const)("kein Plan-Lookup %s", async (_name, profile, expected) => {
    const { supabase, releaseCount } = deferredSupabase();
    releaseCount();
    const result = await getSidebarUserData(supabase, USER, profile);
    expect(mockGetPlanDetails).not.toHaveBeenCalled();
    expect(result.apartmentLimit).toBe(expected);
  });

  it("ohne übergebenes Profil wird es erst geladen und der Plan danach abgefragt (unverändert)", async () => {
    mockGetPlanDetails.mockResolvedValue({ limit_wohnungen: 7 });
    const { supabase, releaseCount } = deferredSupabase({ stripe_subscription_status: "active", stripe_price_id: "price_b" });

    const pending = getSidebarUserData(supabase, USER, null);
    await flush();
    expect(mockGetPlanDetails).not.toHaveBeenCalled();

    releaseCount();
    const result = await pending;
    expect(mockGetPlanDetails).toHaveBeenCalledWith("price_b");
    expect(result.apartmentLimit).toBe(7);
  });
});
