import securityHeadersConfig, {
  SECURITY_HEADERS,
  SECURITY_HEADERS_SOURCE,
  ROBOTS_NOINDEX_SOURCE,
  ROBOTS_NOINDEX_VALUE,
  buildNextHeaders,
} from "@/lib/security-headers"

const EXPECTED_SECURITY_HEADERS = {
  "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=(), interest-cohort=()",
}

function headerMap(headers: { key: string; value: string }[]) {
  return Object.fromEntries(headers.map(({ key, value }) => [key, value]))
}

// Entspricht Nexts Pfadabgleich fuer die verwendeten Quellmuster (path-to-regexp-Teilmenge).
function sourceMatches(source: string, pathname: string) {
  if (source === "/:path*") return true
  return new RegExp(`^${source}$`).test(pathname)
}

describe("SECURITY_HEADERS", () => {
  it("enthaelt genau die Basis-Header mit den bisherigen Proxy-Werten", () => {
    expect(headerMap(SECURITY_HEADERS)).toEqual(EXPECTED_SECURITY_HEADERS)
    expect(SECURITY_HEADERS).toHaveLength(Object.keys(EXPECTED_SECURITY_HEADERS).length)
  })

  it("setzt HSTS ohne preload", () => {
    const hsts = SECURITY_HEADERS.find(({ key }) => key === "Strict-Transport-Security")
    expect(hsts?.value).not.toMatch(/preload/i)
  })

  it("ist auch ueber den Default-Export erreichbar", () => {
    expect(securityHeadersConfig.SECURITY_HEADERS).toBe(SECURITY_HEADERS)
    expect(securityHeadersConfig.buildNextHeaders).toBe(buildNextHeaders)
  })
})

describe("buildNextHeaders", () => {
  describe("Indexierung aktiv (Produktion)", () => {
    const rules = buildNextHeaders({ robotsIndexingEnabled: true })

    it("liefert nur die Sicherheits-Header-Regel, kein X-Robots-Tag", () => {
      expect(rules).toHaveLength(1)
      expect(rules[0].source).toBe(SECURITY_HEADERS_SOURCE)
      expect(headerMap(rules[0].headers)).toEqual(EXPECTED_SECURITY_HEADERS)
      expect(JSON.stringify(rules)).not.toMatch(/x-robots-tag/i)
    })

    it.each(["/", "/preise", "/impressum", "/api/health", "/api/stripe/checkout-session", "/_next/static/chunks/a.js", "/favicon.ico", "/robots.txt", "/dashboard"])(
      "deckt %s ab",
      (pathname) => {
        expect(sourceMatches(rules[0].source, pathname)).toBe(true)
      },
    )
  })

  describe("Indexierung deaktiviert (Staging)", () => {
    const rules = buildNextHeaders({ robotsIndexingEnabled: false })

    it("liefert Sicherheits-Header und zusaetzlich den unveraenderten X-Robots-Tag-Block", () => {
      expect(rules).toHaveLength(2)
      expect(rules[0].source).toBe(SECURITY_HEADERS_SOURCE)
      expect(headerMap(rules[0].headers)).toEqual(EXPECTED_SECURITY_HEADERS)
      expect(rules[1]).toEqual({
        source: "/((?!api/|_next/|favicon.ico|robots.txt).*)",
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" }],
      })
      expect(rules[1].source).toBe(ROBOTS_NOINDEX_SOURCE)
      expect(rules[1].headers[0].value).toBe(ROBOTS_NOINDEX_VALUE)
    })

    it("X-Robots-Tag gilt weiterhin nicht fuer api/, _next/, favicon.ico und robots.txt", () => {
      const source = rules[1].source
      for (const pathname of ["/", "/preise", "/dashboard"]) {
        expect(sourceMatches(source, pathname)).toBe(true)
      }
      for (const pathname of ["/api/health", "/_next/static/a.js", "/favicon.ico", "/robots.txt"]) {
        expect(sourceMatches(source, pathname)).toBe(false)
      }
    })

    it("Sicherheits-Header gelten auch auf den vom Noindex ausgenommenen Pfaden", () => {
      for (const pathname of ["/api/health", "/_next/static/a.js", "/favicon.ico", "/robots.txt"]) {
        expect(sourceMatches(rules[0].source, pathname)).toBe(true)
      }
    })
  })

  it("gibt bei jedem Aufruf unabhaengige Kopien zurueck (keine geteilte Mutation)", () => {
    const first = buildNextHeaders({ robotsIndexingEnabled: true })
    first[0].headers[0].value = "manipuliert"
    const second = buildNextHeaders({ robotsIndexingEnabled: true })
    expect(second[0].headers[0].value).toBe(SECURITY_HEADERS[0].value)
    expect(SECURITY_HEADERS[0].value).not.toBe("manipuliert")
  })
})
