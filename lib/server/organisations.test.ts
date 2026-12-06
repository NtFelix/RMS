/** @jest-environment node */

/**
 * Welle 3.5: Die Organisationen der Sidebar werden mit den Sidebar-Daten einmal serverseitig geladen
 * (loadSidebarOrganisations, dieselbe Logik wie getMyOrganisationsAction) statt per zwei seriellen Server Actions.
 * - Fehler führen nie zum Abbruch, sondern zu null (der Client lädt dann wie bisher selbst).
 * - getMyOrganisationsAction prüft weiterhin selbst die Anmeldung.
 * Alle Daten sind synthetische Platzhalter.
 */

import type { SupabaseClient, User } from "@supabase/supabase-js";
import { safeRpcCall } from "@/lib/error-handling";
import { ensureAuth } from "@/lib/auth-utils";
import { loadSidebarOrganisations } from "./organisations";

jest.mock("@/lib/error-handling", () => ({ safeRpcCall: jest.fn() }));
jest.mock("@/utils/logger", () => ({ logger: { error: jest.fn(), warn: jest.fn(), info: jest.fn(), debug: jest.fn() } }));
jest.mock("@/lib/posthog-logger", () => ({ posthogLogger: { error: jest.fn(), warn: jest.fn(), info: jest.fn() } }));
jest.mock("next/headers", () => ({ cookies: jest.fn(async () => ({ get: () => undefined })), headers: jest.fn() }));

const mockRpc = safeRpcCall as jest.Mock;
const mockEnsureAuth = ensureAuth as jest.Mock;
const USER = { id: "user-1", email: "test@example.com", user_metadata: {} } as unknown as User;
const SHARED = { organisation_id: "org-a", owner_id: "owner-x", rolle: "admin", name: "Organisation A" };
const PERSONAL = { organisation_id: "org-p", owner_id: "user-1", rolle: "owner", name: "Privat", ist_versteckt: true };

/** Supabase-Fake: eigene Owner-Mitgliedschaften und die Organisation der aktiven ID */
function fakeSupabase(opts: { owned?: unknown; ownedThrows?: boolean } = {}) {
  const from = jest.fn((table: string) => {
    if (opts.ownedThrows) throw new Error("network down");
    const chain: Record<string, unknown> = {};
    for (const m of ["select", "eq"]) chain[m] = () => chain;
    chain.order = async () => ({ data: opts.owned ?? [{ organisation_id: "org-p" }], error: null });
    chain.maybeSingle = async () => ({ data: table === "Organisation" ? { ist_versteckt: false, owner_id: "owner-x" } : null, error: null });
    return chain;
  });
  return { from } as unknown as SupabaseClient & { from: jest.Mock };
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(console, "error").mockImplementation(() => {});
  mockRpc.mockImplementation(async (_s: unknown, name: string) =>
    name === "get_my_organisations" ? { success: true, data: [SHARED, PERSONAL] } : { success: true, data: "org-a" });
});
afterEach(() => jest.restoreAllMocks());

describe("loadSidebarOrganisations (Welle 3.5)", () => {
  it("liefert die geteilten Organisationen (ohne die persönliche) und die aktive ID, mit dem übergebenen Client", async () => {
    const supabase = fakeSupabase();
    const result = await loadSidebarOrganisations(supabase, USER);

    expect(result).toEqual({ organisations: [SHARED], currentOrgId: "org-a" });
    expect(mockRpc).toHaveBeenCalledWith(supabase, "get_my_organisations", undefined, { userId: "user-1" });
  });

  it("die persönliche Organisation als aktive wird zu null (UI: Privat)", async () => {
    mockRpc.mockImplementation(async (_s: unknown, name: string) =>
      name === "get_my_organisations" ? { success: true, data: [SHARED] } : { success: true, data: "org-p" });
    expect(await loadSidebarOrganisations(fakeSupabase(), USER)).toEqual({ organisations: [SHARED], currentOrgId: null });
  });

  it("eine Exception wird zu null (kein Abbruch des Layouts) und geloggt", async () => {
    expect(await loadSidebarOrganisations(fakeSupabase({ ownedThrows: true }), USER)).toBeNull();
    expect(console.error).toHaveBeenCalledWith("[getSidebarUserData] Failed to load organisations:", expect.any(Error));
  });

  it("scheitert auch der Fallback (success: false), wird es null", async () => {
    mockRpc.mockResolvedValue({ success: false, message: "rpc missing" });
    const supabase = fakeSupabase();
    // Fallback-Abfrage auf Organisation_Mitglieder scheitert
    supabase.from.mockImplementation(() => {
      const chain: Record<string, unknown> = {};
      for (const m of ["select", "eq"]) chain[m] = () => chain;
      chain.order = async () => ({ data: [], error: null });
      chain.then = (resolve: (v: unknown) => unknown) => resolve({ data: null, error: { message: "denied", code: "42501" } });
      return chain;
    });
    expect(await loadSidebarOrganisations(supabase, USER)).toBeNull();
  });
});

describe("getMyOrganisationsAction prüft weiterhin selbst die Anmeldung", () => {
  // jest.setup.js stellt ensureAuth als Mock bereit; geladen wird die echte Server Action
  const { getMyOrganisationsAction } = jest.requireActual("@/app/organisation-actions") as typeof import("@/app/organisation-actions");

  it("nicht angemeldet: Fehlerantwort, keine Abfrage", async () => {
    mockEnsureAuth.mockRejectedValueOnce(new Error("Nicht authentifiziert. Bitte melden Sie sich an."));
    const result = await getMyOrganisationsAction();
    expect(result.success).toBe(false);
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it("angemeldet: gleiche Daten wie im Gate, mit Client und Nutzer aus ensureAuth", async () => {
    const supabase = fakeSupabase();
    mockEnsureAuth.mockResolvedValueOnce({ supabase, user: USER });
    const result = await getMyOrganisationsAction();
    expect(result).toEqual({ success: true, data: [SHARED], currentOrgId: "org-a" });
    expect(mockRpc).toHaveBeenCalledWith(supabase, "get_my_organisations", undefined, { userId: "user-1" });
  });
});
