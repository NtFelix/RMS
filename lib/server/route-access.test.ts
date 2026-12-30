/** @jest-environment node */

import { headers } from "next/headers"
import { NextResponse } from "next/server"
import { redirect } from "next/navigation"
import { ROUTES } from "@/lib/constants"
import {
  redirectAuthenticatedAuthRoute,
  requireActiveSubscription,
  requireAuthenticatedUser,
  requireAuthenticatedUserForApi,
} from "./route-access"
import { createSupabaseServerClient } from "@/lib/supabase-server"
import { isTestEnv } from "@/lib/test-utils"

jest.mock("next/headers", () => ({ headers: jest.fn() }))
jest.mock("next/server", () => ({
  NextResponse: {
    json: jest.fn((body: unknown, init?: { status?: number; headers?: Record<string, string> }) => ({
      body,
      status: init?.status ?? 200,
      headers: init?.headers,
    })),
  },
}))
jest.mock("next/navigation", () => ({
  redirect: jest.fn(),
  unstable_rethrow: jest.fn(),
}))
jest.mock("@/lib/test-utils", () => ({ isTestEnv: jest.fn(() => false) }))
jest.mock("@/lib/supabase-server", () => ({ createSupabaseServerClient: jest.fn() }))

function requestHeaders(pathname: string | null, search = "") {
  const hdrs = new Headers({ "x-current-search": search })
  if (pathname) hdrs.set("x-current-pathname", pathname)
  return hdrs
}

function encodeUserHeader(user: Record<string, unknown>) {
  return btoa(encodeURIComponent(JSON.stringify(user)))
}

async function signUserHeader(user: Record<string, unknown>, secret: string) {
  const userData = JSON.stringify(user)
  const encoder = new TextEncoder()
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  )
  const sigBuffer = await crypto.subtle.sign("HMAC", key, encoder.encode(userData))
  return Array.from(new Uint8Array(sigBuffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("")
}

describe("redirectAuthenticatedAuthRoute", () => {
  const getUser = jest.fn()

  beforeEach(() => {
    jest.clearAllMocks()
    ;(headers as jest.Mock).mockResolvedValue(new Headers())
    getUser.mockResolvedValue({ data: { user: { id: "user-1" } }, error: null })
    ;(createSupabaseServerClient as jest.Mock).mockResolvedValue({ auth: { getUser } })
  })

  it("redirects an authenticated user away from auth pages to the dashboard", async () => {
    await redirectAuthenticatedAuthRoute(requestHeaders("/auth/register"))

    expect(redirect).toHaveBeenCalledWith(ROUTES.HOME)
  })

  it("honours a relative redirect parameter and ignores absolute URLs", async () => {
    await redirectAuthenticatedAuthRoute(requestHeaders("/auth/register", "?redirect=%2Fmieter"))
    expect(redirect).toHaveBeenLastCalledWith("/mieter")

    await redirectAuthenticatedAuthRoute(requestHeaders("/auth/register", "?redirect=https%3A%2F%2Fevil.example"))
    expect(redirect).toHaveBeenLastCalledWith(ROUTES.HOME)
  })

  it.each(["//evil.example", "/\\evil.example", "///evil.example"])(
    "ignores the protocol-relative redirect target %s",
    async (target) => {
      await redirectAuthenticatedAuthRoute(
        requestHeaders("/auth/register", `?redirect=${encodeURIComponent(target)}`),
      )

      expect(redirect).toHaveBeenLastCalledWith(ROUTES.HOME)
    },
  )

  it.each(["/auth/login-x", "/auth/update-password-foo"])(
    "redirects authenticated users on the look-alike path %s",
    async (pathname) => {
      await redirectAuthenticatedAuthRoute(requestHeaders(pathname))

      expect(redirect).toHaveBeenCalledWith(ROUTES.HOME)
    },
  )

  it.each(["/auth/login", "/auth/login/sub", "/auth/update-password"])(
    "leaves %s reachable for authenticated users",
    async (pathname) => {
      await redirectAuthenticatedAuthRoute(requestHeaders(pathname))

      expect(createSupabaseServerClient).not.toHaveBeenCalled()
      expect(redirect).not.toHaveBeenCalled()
    },
  )

  it("does not redirect unauthenticated users", async () => {
    getUser.mockResolvedValue({ data: { user: null }, error: null })

    await redirectAuthenticatedAuthRoute(requestHeaders("/auth/register"))

    expect(redirect).not.toHaveBeenCalled()
  })
})

describe("requireAuthenticatedUser header verification", () => {
  const getUser = jest.fn()
  const originalSecret = process.env.USER_HEADER_SECRET
  const spoofedUser = { id: "00000000-0000-0000-0000-000000000001", email: "spoofed@example.com" }

  beforeEach(() => {
    jest.clearAllMocks()
    delete process.env.USER_HEADER_SECRET
    getUser.mockResolvedValue({ data: { user: null }, error: null })
    ;(createSupabaseServerClient as jest.Mock).mockResolvedValue({ auth: { getUser } })
  })

  afterAll(() => {
    if (originalSecret === undefined) {
      delete process.env.USER_HEADER_SECRET
    } else {
      process.env.USER_HEADER_SECRET = originalSecret
    }
  })

  it("ignores unsigned x-user-data when USER_HEADER_SECRET is unset and falls back to supabase.auth.getUser()", async () => {
    const hdrs = new Headers({
      "x-user-data": encodeUserHeader(spoofedUser),
      "x-current-pathname": "/agenten",
    })
    ;(headers as jest.Mock).mockResolvedValue(hdrs)

    await requireAuthenticatedUser()

    expect(getUser).toHaveBeenCalledTimes(1)
    expect(redirect).toHaveBeenCalledWith(`${ROUTES.LOGIN}?redirect=%2Fagenten`)
  })

  it("ignores unsigned x-user-data when USER_HEADER_SECRET is empty string", async () => {
    process.env.USER_HEADER_SECRET = ""
    const hdrs = new Headers({
      "x-user-data": encodeUserHeader(spoofedUser),
      "x-current-pathname": "/dashboard",
    })
    ;(headers as jest.Mock).mockResolvedValue(hdrs)

    await requireAuthenticatedUser()

    expect(getUser).toHaveBeenCalledTimes(1)
    expect(redirect).toHaveBeenCalledWith(`${ROUTES.LOGIN}?redirect=%2Fdashboard`)
  })

  it("falls back to supabase.auth.getUser() and authenticates valid session when USER_HEADER_SECRET is unset", async () => {
    const sessionUser = { id: "real-user-1", email: "real@example.com" }
    getUser.mockResolvedValue({ data: { user: sessionUser }, error: null })
    ;(headers as jest.Mock).mockResolvedValue(new Headers())

    const result = await requireAuthenticatedUser()

    expect(getUser).toHaveBeenCalledTimes(1)
    expect(result.user).toEqual(sessionUser)
    expect(redirect).not.toHaveBeenCalled()
  })

  it("trusts x-user-data without calling supabase.auth.getUser() when USER_HEADER_SECRET and HMAC signature are valid", async () => {
    const secret = "test-user-header-secret"
    process.env.USER_HEADER_SECRET = secret
    const validUser = { id: "verified-user-1", email: "verified@example.com" }
    const signature = await signUserHeader(validUser, secret)

    const hdrs = new Headers({
      "x-user-data": encodeUserHeader(validUser),
      "x-user-signature": signature,
    })
    ;(headers as jest.Mock).mockResolvedValue(hdrs)

    const result = await requireAuthenticatedUser()

    expect(getUser).not.toHaveBeenCalled()
    expect(result.user).toEqual(validUser)
    expect(redirect).not.toHaveBeenCalled()
  })

  it.each([
    ["odd-length hex", "abc"],
    ["non-hex characters", "z".repeat(64)],
    ["short hex", "abcd1234"],
    ["oversized hex", "a".repeat(66)],
    ["wrong valid-format HMAC", "0".repeat(64)],
  ])("rejects %s signature and falls back to supabase.auth.getUser()", async (_label, badSignature) => {
    process.env.USER_HEADER_SECRET = "test-user-header-secret"
    const warnSpy = jest.spyOn(console, "warn").mockImplementation(() => {})
    const hdrs = new Headers({
      "x-user-data": encodeUserHeader(spoofedUser),
      "x-user-signature": badSignature,
      "x-current-pathname": "/dashboard",
    })
    ;(headers as jest.Mock).mockResolvedValue(hdrs)

    await requireAuthenticatedUser()

    expect(warnSpy).toHaveBeenCalled()
    expect(getUser).toHaveBeenCalledTimes(1)
    expect(redirect).toHaveBeenCalledWith(`${ROUTES.LOGIN}?redirect=%2Fdashboard`)
    warnSpy.mockRestore()
  })
})

describe("requireAuthenticatedUserForApi", () => {
  const getUser = jest.fn()
  const originalSecret = process.env.USER_HEADER_SECRET
  const spoofedUser = { id: "00000000-0000-0000-0000-000000000001" }

  beforeEach(() => {
    jest.clearAllMocks()
    delete process.env.USER_HEADER_SECRET
    getUser.mockResolvedValue({ data: { user: null }, error: null })
    ;(createSupabaseServerClient as jest.Mock).mockResolvedValue({ auth: { getUser } })
  })

  afterAll(() => {
    if (originalSecret === undefined) {
      delete process.env.USER_HEADER_SECRET
    } else {
      process.env.USER_HEADER_SECRET = originalSecret
    }
  })

  it("returns 401 when unauthenticated even if unsigned x-user-data is sent and USER_HEADER_SECRET is unset", async () => {
    ;(headers as jest.Mock).mockResolvedValue(
      new Headers({ "x-user-data": encodeUserHeader(spoofedUser) }),
    )

    const result = await requireAuthenticatedUserForApi()

    expect(getUser).toHaveBeenCalledTimes(1)
    expect(NextResponse.json).toHaveBeenCalledWith(
      { error: "Not authenticated" },
      expect.objectContaining({ status: 401 }),
    )
    expect(result).toEqual(expect.objectContaining({ status: 401 }))
  })

  it("calls supabase.auth.getUser() directly even if signed x-user-data headers are present", async () => {
    const secret = "test-user-header-secret"
    process.env.USER_HEADER_SECRET = secret
    const signature = await signUserHeader(spoofedUser, secret)
    ;(headers as jest.Mock).mockResolvedValue(
      new Headers({
        "x-user-data": encodeUserHeader(spoofedUser),
        "x-user-signature": signature,
      }),
    )

    const result = await requireAuthenticatedUserForApi()

    expect(getUser).toHaveBeenCalledTimes(1)
    expect(headers).not.toHaveBeenCalled()
    expect(result).toEqual(expect.objectContaining({ status: 401 }))
  })
})

describe("requireActiveSubscription", () => {
  const getUser = jest.fn()
  const rpc = jest.fn()
  const vormerkung = jest.fn()
  const from = jest.fn((_tabelle: string) => ({ select: () => ({ maybeSingle: vormerkung }) }))
  const abo = (status: string) => ({
    data: [{ organisation_id: "org-1", stripe_subscription_status: status, stripe_price_id: "price_1", darf_verwalten: false }],
    error: null,
  })

  beforeEach(() => {
    jest.clearAllMocks()
    ;(isTestEnv as jest.Mock).mockReturnValue(false)
    ;(headers as jest.Mock).mockResolvedValue(new Headers())
    vormerkung.mockResolvedValue({ data: null, error: null })
    getUser.mockResolvedValue({ data: { user: { id: "member-1" } }, error: null })
    ;(createSupabaseServerClient as jest.Mock).mockResolvedValue({ auth: { getUser }, rpc, from })
  })

  it.each(["active", "trialing"])(
    "lets a member without an own subscription in when the organisation is %s",
    async (status) => {
      rpc.mockResolvedValue(abo(status))

      const result = await requireActiveSubscription()

      expect(redirect).not.toHaveBeenCalled()
      expect(result.profile?.stripe_subscription_status).toBe(status)
      expect(rpc).toHaveBeenCalledWith("get_organisation_abo")
      expect(from).not.toHaveBeenCalled()
    },
  )

  it.each([
    ["has no subscription", abo("inactive")],
    ["is past due", abo("past_due")],
    ["does not list the user as a member", { data: [], error: null }],
  ])("locks when the organisation %s", async (_label, result) => {
    rpc.mockResolvedValue(result)

    await requireActiveSubscription()

    expect(redirect).toHaveBeenCalledWith(expect.stringMatching(/^\/subscription-locked/))
  })

  it("sends an account scheduled for deletion to the page where it can be revoked", async () => {
    ;(redirect as unknown as jest.Mock).mockImplementationOnce(() => { throw new Error("NEXT_REDIRECT") })
    rpc.mockResolvedValue({ data: [], error: null })
    vormerkung.mockResolvedValue({ data: { loeschen_ab: "2027-01-29T12:00:00Z" }, error: null })

    await expect(requireActiveSubscription()).rejects.toThrow("NEXT_REDIRECT")

    expect(from).toHaveBeenCalledWith("Konto_Loeschungen")
    expect(redirect).toHaveBeenCalledWith(ROUTES.ACCOUNT_DELETION)
  })

  it("throws instead of unlocking when the subscription cannot be read", async () => {
    const consoleSpy = jest.spyOn(console, "error").mockImplementation(() => {})
    rpc.mockResolvedValue({ data: null, error: { message: "timeout" } })

    await expect(requireActiveSubscription()).rejects.toThrow("Failed to fetch subscription")
    consoleSpy.mockRestore()
  })
})
