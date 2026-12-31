/**
 * @jest-environment node
 */
const mockGetFeatureFlagsForSEO = jest.fn()

jest.mock("@/lib/posthog-feature-flags", () => ({
  getFeatureFlagsForSEO: (...args: unknown[]) => mockGetFeatureFlagsForSEO(...args),
}))

import sitemap from "@/app/sitemap"

describe("app/sitemap.ts", () => {
  const excludedPaths = ["/auth/login", "/datenschutz", "/agb", "/impressum"]

  beforeEach(() => {
    mockGetFeatureFlagsForSEO.mockReset()
  })

  it("enthaelt Kernseiten und keine Legal- oder Login-URLs bei deaktivierten Feature-Flags", async () => {
    mockGetFeatureFlagsForSEO.mockResolvedValue({
      showLoesungen: false,
      showProdukte: false,
      showMcpServer: false,
      showApi: false,
    })

    const entries = await sitemap()
    const urls = entries.map((entry) => entry.url)
    const paths = urls.map((url) => new URL(url).pathname)

    expect(paths).toEqual(
      expect.arrayContaining([
        "/",
        "/preise",
        "/funktionen/betriebskosten",
        "/funktionen/wohnungsverwaltung",
        "/funktionen/finanzverwaltung",
        "/auth/register",
      ]),
    )

    for (const excludedPath of excludedPaths) {
      expect(paths).not.toContain(excludedPath)
    }

    expect(paths).not.toContain("/loesungen/privatvermieter")
    expect(paths).not.toContain("/warteliste/mobile-app")
    expect(paths).not.toContain("/funktionen/mcp-server")
    expect(paths).not.toContain("/funktionen/api")
    expect(new Set(urls).size).toBe(urls.length)
  })

  it("ergaenzt Feature-Flag-Seiten ohne Legal- oder Login-URLs aufzunehmen", async () => {
    mockGetFeatureFlagsForSEO.mockResolvedValue({
      showLoesungen: true,
      showProdukte: true,
      showMcpServer: true,
      showApi: true,
    })

    const entries = await sitemap()
    const paths = entries.map((entry) => new URL(entry.url).pathname)

    expect(paths).toEqual(
      expect.arrayContaining([
        "/loesungen/privatvermieter",
        "/loesungen/kleine-mittlere-hausverwaltungen",
        "/loesungen/grosse-hausverwaltungen",
        "/warteliste/browser-erweiterung",
        "/warteliste/mobile-app",
        "/funktionen/mcp-server",
        "/funktionen/api",
        "/auth/register",
      ]),
    )

    for (const excludedPath of excludedPaths) {
      expect(paths).not.toContain(excludedPath)
    }
  })
})
