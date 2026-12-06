/**
 * Welle 3.5: Die Sidebar lädt nichts im Browser nach, was der Server schon geliefert hat.
 * - useSidebarOrganisations: Organisationen kommen vom Layout-Gate; ohne sie (Gate-Fehler) wie bisher per Server Action.
 * - useUserProfile / useApartmentUsage: mit Serverdaten kein getUser, keine Zählung, kein Profil- und Plan-Request.
 * Alle Daten sind synthetische Platzhalter.
 */

import { renderHook, waitFor } from "@testing-library/react"
import { getMyOrganisationsAction } from "@/app/organisation-actions"
import { useSidebarOrganisations } from "@/components/dashboard/sidebar-shared"
import { useUserProfile } from "@/hooks/use-user-profile"
import { useApartmentUsage } from "@/hooks/use-apartment-usage"
import type { User } from "@supabase/supabase-js"

jest.mock("@/app/organisation-actions", () => ({
  getMyOrganisationsAction: jest.fn(),
  switchOrganisationAction: jest.fn(),
}))
jest.mock("posthog-js/react", () => ({ useFeatureFlagEnabled: () => false }))
jest.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: jest.fn() }) }))

const mockGetUser = jest.fn()
const mockFrom = jest.fn()
// one client like the real browser singleton (a new object per call would re-run the effects endlessly)
const mockClient = { auth: { getUser: (...a: unknown[]) => mockGetUser(...a) }, from: (...a: unknown[]) => mockFrom(...a) }
jest.mock("@/utils/supabase/client", () => ({ createClient: () => mockClient }))

const mockAction = getMyOrganisationsAction as jest.Mock
const ORGS = [{ organisation_id: "org-a", owner_id: "owner-x", rolle: "admin" as const, name: "Organisation A" }]
const USER = { id: "user-1", email: "test@example.com", user_metadata: {} } as unknown as User

beforeEach(() => {
  jest.clearAllMocks()
  sessionStorage.clear()
  mockAction.mockResolvedValue({ success: true, data: [{ ...ORGS[0], name: "vom Client" }], currentOrgId: "org-a" })
  mockGetUser.mockResolvedValue({ data: { user: USER }, error: null })
  mockFrom.mockImplementation(() => {
    const chain: Record<string, unknown> = {}
    for (const m of ["select", "eq"]) chain[m] = () => chain
    chain.single = async () => ({ data: { stripe_subscription_status: "active", stripe_price_id: null }, error: null })
    chain.then = (resolve: (v: unknown) => unknown) => resolve({ count: 9, error: null })
    return chain
  })
  global.fetch = jest.fn() as unknown as typeof fetch
})

describe("useSidebarOrganisations (Welle 3.5)", () => {
  it("nutzt die Organisationen vom Gate: keine Server Action, kein sessionStorage", async () => {
    const { result } = renderHook(() => useSidebarOrganisations("user-1", { organisations: ORGS, currentOrgId: "org-a" }))

    expect(result.current).toEqual({ organisations: ORGS, currentOrgId: "org-a" }) // schon im ersten Render
    await new Promise((r) => setTimeout(r, 0))
    expect(mockAction).not.toHaveBeenCalled()
    expect(sessionStorage.getItem("cached_organisations:user-1")).toBeNull()
  })

  it("zwei Aufrufer (Layout und Rail) lösen zusammen keinen Request aus", async () => {
    const initial = { organisations: ORGS, currentOrgId: null }
    renderHook(() => useSidebarOrganisations("user-1", initial))
    renderHook(() => useSidebarOrganisations("user-1", initial))
    await new Promise((r) => setTimeout(r, 0))
    expect(mockAction).not.toHaveBeenCalled()
  })

  it("folgt neuen Serverdaten (neuer Gate-Render)", () => {
    const { result, rerender } = renderHook(({ initial }) => useSidebarOrganisations("user-1", initial), {
      initialProps: { initial: { organisations: ORGS, currentOrgId: "org-a" } as { organisations: typeof ORGS; currentOrgId: string | null } },
    })
    rerender({ initial: { organisations: [], currentOrgId: null } })
    expect(result.current).toEqual({ organisations: [], currentOrgId: null })
  })

  it.each([
    ["null (Gate konnte nicht laden)", null],
    ["fehlend", undefined],
  ])("Fallback bei %s: lädt wie bisher per Server Action und cached in sessionStorage", async (_name, initial) => {
    const { result } = renderHook(() => useSidebarOrganisations("user-1", initial))

    await waitFor(() => expect(result.current.currentOrgId).toBe("org-a"))
    expect(mockAction).toHaveBeenCalledTimes(1)
    expect(result.current.organisations[0].name).toBe("vom Client")
    expect(sessionStorage.getItem("cached_organisations:user-1")).not.toBeNull()
  })
})

describe("useUserProfile / useApartmentUsage mit Serverdaten (Welle 3.5)", () => {
  it("useUserProfile mit Serverdaten: kein getUser aus dem Browser", async () => {
    const { result } = renderHook(() => useUserProfile({ user: USER, userName: "Test", userEmail: "test@example.com", userInitials: "T" }))
    await new Promise((r) => setTimeout(r, 0))
    expect(mockGetUser).not.toHaveBeenCalled()
    expect(result.current.userName).toBe("Test")
    expect(result.current.isLoading).toBe(false)
  })

  it("useUserProfile ohne Serverdaten (andere Aufrufer): lädt wie bisher", async () => {
    const { result } = renderHook(() => useUserProfile())
    await waitFor(() => expect(result.current.isLoading).toBe(false))
    expect(mockGetUser).toHaveBeenCalledTimes(1)
    expect(result.current.user).toEqual(USER)
  })

  it("useApartmentUsage mit Serverdaten: keine Zählung, kein Profil, kein Plan-Request; folgt neuen Serverdaten", async () => {
    const { result, rerender } = renderHook(({ count, limit }) => useApartmentUsage(USER, { count, limit }), {
      initialProps: { count: 3, limit: 10 as number | null },
    })
    await new Promise((r) => setTimeout(r, 0))
    expect(mockFrom).not.toHaveBeenCalled()
    expect(global.fetch).not.toHaveBeenCalled()
    expect(result.current).toMatchObject({ count: 3, limit: 10, isLoading: false, progressPercentage: 30 })

    rerender({ count: 4, limit: 10 })
    expect(result.current.count).toBe(4)
  })

  it("useApartmentUsage ohne Serverdaten: lädt wie bisher", async () => {
    const { result } = renderHook(() => useApartmentUsage(USER))
    await waitFor(() => expect(result.current.count).toBe(9))
    expect(mockFrom).toHaveBeenCalledWith("Wohnungen")
  })
})
