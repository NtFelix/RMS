import { fetchOrganisationAbo } from "@/lib/organisation-abo"
import { createSupabaseServerClient } from "@/lib/supabase-server"
import { getOrganisationAbo } from "./organisation-abo"

jest.mock("react", () => ({
  ...jest.requireActual("react"),
  cache: <T extends (...args: unknown[]) => unknown>(fn: T) => fn,
}))

jest.mock("@/lib/supabase-server", () => ({
  createSupabaseServerClient: jest.fn(),
}))

jest.mock("@/lib/organisation-abo", () => ({
  fetchOrganisationAbo: jest.fn(),
}))

describe("getOrganisationAbo", () => {
  const mockGetUser = jest.fn()
  const mockSupabase = { auth: { getUser: mockGetUser } }

  beforeEach(() => {
    jest.clearAllMocks()
    ;(createSupabaseServerClient as jest.Mock).mockResolvedValue(mockSupabase)
  })

  it("returns null without calling get_organisation_abo when no user is signed in", async () => {
    mockGetUser.mockResolvedValue({ data: { user: null }, error: null })

    await expect(getOrganisationAbo()).resolves.toBeNull()
    expect(fetchOrganisationAbo).not.toHaveBeenCalled()
  })

  it("returns null without calling get_organisation_abo on AuthSessionMissingError", async () => {
    const err = Object.assign(new Error("Auth session missing!"), {
      name: "AuthSessionMissingError",
    })
    mockGetUser.mockResolvedValue({ data: { user: null }, error: err })

    await expect(getOrganisationAbo()).resolves.toBeNull()
    expect(fetchOrganisationAbo).not.toHaveBeenCalled()
  })

  it("throws on unexpected auth errors (fail-closed)", async () => {
    const err = new Error("Auth service unreachable")
    mockGetUser.mockResolvedValue({ data: { user: null }, error: err })

    await expect(getOrganisationAbo()).rejects.toThrow("Auth service unreachable")
    expect(fetchOrganisationAbo).not.toHaveBeenCalled()
  })

  it("calls fetchOrganisationAbo for authenticated users", async () => {
    const abo = { organisation_id: "org-1", stripe_subscription_status: "active" }
    mockGetUser.mockResolvedValue({ data: { user: { id: "user-1" } }, error: null })
    ;(fetchOrganisationAbo as jest.Mock).mockResolvedValue(abo)

    await expect(getOrganisationAbo()).resolves.toEqual(abo)
    expect(fetchOrganisationAbo).toHaveBeenCalledWith(mockSupabase)
  })
})
