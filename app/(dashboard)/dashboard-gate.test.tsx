/** @jest-environment node */

/**
 * Welle 3.3: Das Gate fragt headers() (CSP-Nonce) im selben Schritt ab wie Sidebar-Daten und Kautionsrecht, nicht
 * mehr danach. Fehler- und Redirect-Semantik bleiben: Erst nach requireActiveSubscription() läuft irgendetwas davon,
 * ein Redirect oder Fehler dort überspringt alles; ein Fehler der Sidebar-Daten lässt das Gate weiterhin scheitern.
 * Alle Daten sind synthetische Platzhalter.
 */

import React from "react";
import { headers } from "next/headers";
import { hasPermission } from "@/lib/permissions";
import { getSidebarUserData } from "@/lib/server/user-data";
import { requireActiveSubscription } from "@/lib/server/route-access";
import { CSPNonceSync } from "@/components/providers/csp-nonce-sync";
import { DashboardGate } from "./dashboard-gate";

jest.mock("next/headers", () => ({ headers: jest.fn() }));
jest.mock("@/lib/server/route-access", () => ({ requireActiveSubscription: jest.fn() }));
jest.mock("@/lib/server/user-data", () => ({ getSidebarUserData: jest.fn() }));
jest.mock("@/components/providers/csp-nonce-sync", () => ({ CSPNonceSync: () => null }));
jest.mock("./layout-inner", () => ({ __esModule: true, default: () => null }));
jest.mock("@/components/kaution/kautionen-recht-sync", () => ({ KautionenRechtSync: () => null }));

const mockHeaders = headers as jest.Mock;
const mockRequire = requireActiveSubscription as jest.Mock;
const mockSidebar = getSidebarUserData as jest.Mock;
const mockHasPermission = hasPermission as jest.Mock;

const AUTH = { supabase: { marker: "supabase" }, user: { id: "user-1" }, profile: { stripe_subscription_status: "active", stripe_price_id: null } };

beforeEach(() => {
  jest.resetAllMocks();
  mockRequire.mockResolvedValue(AUTH);
  mockHeaders.mockResolvedValue({ get: (name: string) => (name === "x-nonce" ? "nonce-1" : null) });
  mockHasPermission.mockResolvedValue(true);
});

describe("DashboardGate: headers() parallel zu den Sidebar-Daten (Welle 3.3)", () => {
  it("fragt headers() an, während die Sidebar-Daten noch laden, und gibt die Nonce weiter", async () => {
    let releaseSidebar: (v: unknown) => void = () => {};
    mockSidebar.mockReturnValue(new Promise((resolve) => (releaseSidebar = resolve)));

    const pending = DashboardGate({ children: null });
    await new Promise((resolve) => setImmediate(resolve));
    expect(mockHeaders).toHaveBeenCalledTimes(1); // gestartet, obwohl die Sidebar-Daten noch offen sind
    expect(mockSidebar).toHaveBeenCalledWith(AUTH.supabase, AUTH.user, AUTH.profile);

    releaseSidebar({ user: { id: "user-1" }, modulePermissions: null });
    const element = (await pending) as React.ReactElement<{ children: React.ReactElement[] }>;
    const nonceSync = React.Children.toArray(element.props.children).find((c) => (c as React.ReactElement).type === CSPNonceSync) as React.ReactElement<{ nonce: string }>;
    expect(nonceSync.props.nonce).toBe("nonce-1");
  });

  it.each([
    ["Redirect (Login/Paywall)", new Error("NEXT_REDIRECT;replace;/subscription-locked;307;")],
    ["Profilfehler", new Error("Failed to fetch user profile for subscription check. Please try again.")],
  ])("%s in requireActiveSubscription: derselbe Fehler, nichts danach läuft (auch headers() nicht)", async (_name, error) => {
    mockRequire.mockRejectedValue(error);

    await expect(DashboardGate({ children: null })).rejects.toBe(error);
    expect(mockSidebar).not.toHaveBeenCalled();
    expect(mockHasPermission).not.toHaveBeenCalled();
    expect(mockHeaders).not.toHaveBeenCalled();
  });

  it("ein Fehler der Sidebar-Daten lässt das Gate weiterhin mit genau diesem Fehler scheitern", async () => {
    const error = new Error("sidebar failed");
    mockSidebar.mockRejectedValue(error);

    await expect(DashboardGate({ children: null })).rejects.toBe(error);
  });
});
