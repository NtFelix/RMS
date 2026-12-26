/**
 * @jest-environment node
 */
import { SECURITY_HEADERS } from "@/lib/security-headers"

const mockUpdateSession = jest.fn()

// jest.setup.js ersetzt next/server global durch einen Minimal-Mock ohne NextResponse.next();
// hier genuegt eine kleine Nachbildung mit case-insensitiven Headern.
jest.mock("next/server", () => {
  class FakeHeaders {
    private readonly map = new Map<string, { name: string; values: string[] }>()
    set(name: string, value: string) {
      this.map.set(name.toLowerCase(), { name, values: [value] })
    }
    append(name: string, value: string) {
      const entry = this.map.get(name.toLowerCase())
      if (entry) entry.values.push(value)
      else this.map.set(name.toLowerCase(), { name, values: [value] })
    }
    get(name: string) {
      return this.map.get(name.toLowerCase())?.values.join(", ") ?? null
    }
    delete(name: string) {
      this.map.delete(name.toLowerCase())
    }
    entries() {
      return [...this.map.values()].map(({ name, values }) => [name, values.join(", ")] as [string, string]).values()
    }
    getAll(name: string) {
      return this.map.get(name.toLowerCase())?.values ?? []
    }
  }
  let presetResponseRobotsTag: string | null = null
  const NextResponse = {
    next: () => {
      const headers = new FakeHeaders()
      if (presetResponseRobotsTag) {
        headers.set("X-Robots-Tag", presetResponseRobotsTag)
      }
      return { headers, cookies: { set: jest.fn() } }
    },
    redirect: () => ({ headers: new FakeHeaders() }),
  }
  const makeRequest = (url: string) => {
    const nextUrl = new URL(url)
    return {
      nextUrl: Object.assign(nextUrl, { clone: () => new URL(url) }),
      headers: new FakeHeaders(),
      cookies: { get: () => undefined, getAll: () => [], set: jest.fn() },
    }
  }
  return {
    NextResponse,
    __makeRequest: makeRequest,
    __setPresetResponseRobotsTag: (value: string | null) => {
      presetResponseRobotsTag = value
    },
  }
})

jest.mock("@/utils/supabase/middleware", () => ({
  updateSession: (...args: unknown[]) => mockUpdateSession(...args),
}))
jest.mock("@supabase/ssr", () => ({ createServerClient: jest.fn() }))
jest.mock("@/lib/permissions-core", () => ({ evaluatePermission: jest.fn() }))
jest.mock("@/lib/supabase-env", () => ({
  getSupabasePublicEnv: () => ({ url: "http://localhost:54321", anonKey: "test-anon-key" }),
  sanitizeOrgId: (value?: string) => value ?? null,
  getOrgCookieHeader: () => ({}),
}))

import { config as proxyConfig, proxy } from "@/proxy"
import type { NextRequest } from "next/server"

// eslint-disable-next-line @typescript-eslint/no-require-imports
const makeRequest = (url: string) => (require("next/server").__makeRequest(url) as unknown) as NextRequest
// eslint-disable-next-line @typescript-eslint/no-require-imports
const setPresetResponseRobotsTag = (value: string | null) => require("next/server").__setPresetResponseRobotsTag(value)

describe("proxy.ts Sicherheits-Header", () => {
  const originalSecret = process.env.USER_HEADER_SECRET

  beforeEach(() => {
    mockUpdateSession.mockReset()
    mockUpdateSession.mockResolvedValue(null)
    setPresetResponseRobotsTag(null)
    delete process.env.USER_HEADER_SECRET
  })

  afterAll(() => {
    if (originalSecret === undefined) {
      delete process.env.USER_HEADER_SECRET
    } else {
      process.env.USER_HEADER_SECRET = originalSecret
    }
  })

  it.each(["/auth/login", "/dashboard", "/finanzen/belege", "/agenten"])(
    "setzt auf %s exakt die Werte aus SECURITY_HEADERS plus CSP",
    async (pathname) => {
      const response = await proxy(makeRequest(`https://app.example.test${pathname}`))

      for (const { key, value } of SECURITY_HEADERS) {
        expect(response.headers.get(key)).toBe(value)
      }
      expect(response.headers.get("Content-Security-Policy")).toContain("default-src 'self'")
    },
  )

  it("laesst die bestehende CSP unveraendert (unsafe-inline/unsafe-eval bleiben Folgearbeit)", async () => {
    const response = await proxy(makeRequest("https://app.example.test/auth/login"))
    const csp = response.headers.get("Content-Security-Policy") ?? ""
    expect(csp).toContain("script-src 'self' 'unsafe-inline' 'unsafe-eval'")
    expect(csp).toContain("frame-ancestors 'self'")
  })

  it("does not inject x-user-data when USER_HEADER_SECRET is unset and strips incoming spoofed headers", async () => {
    mockUpdateSession.mockResolvedValue({ id: "user-123", email: "user@example.test" })
    const request = makeRequest("https://app.example.test/dashboard")
    request.headers.set("x-user-data", "spoofed-data")
    request.headers.set("x-user-signature", "spoofed-sig")

    await proxy(request)

    expect(request.headers.get("x-user-data")).toBeNull()
    expect(request.headers.get("x-user-signature")).toBeNull()
  })

  it("injects signed x-user-data and x-user-signature on managed routes including /agenten when USER_HEADER_SECRET is set", async () => {
    process.env.USER_HEADER_SECRET = "test-secret"
    mockUpdateSession.mockResolvedValue({ id: "user-123", email: "user@example.test" })
    const request = makeRequest("https://app.example.test/agenten")

    await proxy(request)

    expect(request.headers.get("x-user-data")).toBeTruthy()
    expect(request.headers.get("x-user-signature")).toMatch(/^[0-9a-f]{64}$/)
    expect(request.headers.get("x-current-pathname")).toBe("/agenten")
  })

  it("strips spoofed x-user-data and x-user-signature on /api/* routes without calling updateSession or mutating CSP", async () => {
    const request = makeRequest("https://app.example.test/api/support/identity")
    request.headers.set("x-user-data", "spoofed-data")
    request.headers.set("x-user-signature", "spoofed-sig")

    const response = await proxy(request)

    expect(request.headers.get("x-user-data")).toBeNull()
    expect(request.headers.get("x-user-signature")).toBeNull()
    expect(mockUpdateSession).not.toHaveBeenCalled()
    expect(response.headers.get("Content-Security-Policy")).toBeNull()
  })

  it("includes /agenten, /agenten/:path*, and /api/:path* in matcher", () => {
    expect(proxyConfig.matcher).toContain("/agenten")
    expect(proxyConfig.matcher).toContain("/agenten/:path*")
    expect(proxyConfig.matcher).toContain("/api/:path*")
  })

  describe("X-Robots-Tag auf parametrisierten Auth-Redirect-URLs", () => {
    it.each([
      "/auth/login?redirect=/finanzen",
      "/auth/register?redirect=/dashboard",
      "/auth/login?redirect=",
      "/auth/register?redirect=",
    ])("setzt X-Robots-Tag: noindex, nofollow auf %s", async (pathWithQuery) => {
      const response = await proxy(makeRequest(`https://app.example.test${pathWithQuery}`))
      expect(response.headers.get("X-Robots-Tag")).toBe("noindex, nofollow")
    })

    it.each([
      "/auth/login",
      "/auth/register",
      "/auth/login?source=header",
      "/dashboard?redirect=/finanzen",
    ])("setzt keinen X-Robots-Tag auf %s", async (pathWithQuery) => {
      const response = await proxy(makeRequest(`https://app.example.test${pathWithQuery}`))
      expect(response.headers.get("X-Robots-Tag")).toBeNull()
    })

    it("ueberschreibt keinen bereits gesetzten strengeren X-Robots-Tag", async () => {
      setPresetResponseRobotsTag("noindex, nofollow, noarchive")
      const response = await proxy(makeRequest("https://app.example.test/auth/login?redirect=/finanzen"))
      expect(response.headers.get("X-Robots-Tag")).toBe("noindex, nofollow, noarchive")
    })

    it("erweitert ein bestehendes noindex ohne nofollow auf noindex, nofollow", async () => {
      setPresetResponseRobotsTag("noindex")
      const response = await proxy(makeRequest("https://app.example.test/auth/login?redirect=/finanzen"))
      expect(response.headers.get("X-Robots-Tag")).toBe("noindex, nofollow")
    })
  })
})
