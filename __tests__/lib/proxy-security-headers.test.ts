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
  const NextResponse = {
    next: () => ({ headers: new FakeHeaders(), cookies: { set: jest.fn() } }),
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
  return { NextResponse, __makeRequest: makeRequest }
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

import { proxy } from "@/proxy"
import type { NextRequest } from "next/server"

// eslint-disable-next-line @typescript-eslint/no-require-imports
const makeRequest = (url: string) => (require("next/server").__makeRequest(url) as unknown) as NextRequest

describe("proxy.ts Sicherheits-Header", () => {
  beforeEach(() => {
    mockUpdateSession.mockReset()
    mockUpdateSession.mockResolvedValue(null)
  })

  it.each(["/auth/login", "/dashboard", "/finanzen/belege"])(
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
})
