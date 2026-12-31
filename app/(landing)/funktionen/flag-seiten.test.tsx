import { render, screen } from "@testing-library/react"
import { useFeatureFlagRedirect } from "@/hooks/use-feature-flag-redirect"
import { POSTHOG_FEATURE_FLAGS } from "@/lib/constants"
import { getFeatureFlagsForSEO } from "@/lib/posthog-feature-flags"
import { pageMetadata, privateNoindexMetadata } from "@/lib/seo/metadata"
import { generateMetadata as apiMetadata } from "./api/layout"
import ApiPage from "./api/page"
import { generateMetadata as mcpMetadata } from "./mcp-server/layout"
import McpPage from "./mcp-server/page"

jest.mock("@/lib/posthog-feature-flags", () => ({ getFeatureFlagsForSEO: jest.fn() }))
jest.mock("@/hooks/use-feature-flag-redirect", () => ({ useFeatureFlagRedirect: jest.fn() }))
jest.mock("posthog-js/react", () => ({ useFeatureFlagEnabled: jest.fn() }))

const AUS = { showLoesungen: false, showProdukte: false, showMcpServer: false, showApi: false }

describe.each([
  { name: "MCP-Server", Seite: McpPage, flag: POSTHOG_FEATURE_FLAGS.SHOW_MCP_SERVER, seo: "showMcpServer", metadata: mcpMetadata, erwartet: pageMetadata.funktionenMcpServer },
  { name: "API", Seite: ApiPage, flag: POSTHOG_FEATURE_FLAGS.SHOW_API, seo: "showApi", metadata: apiMetadata, erwartet: pageMetadata.funktionenApi },
])("$name", ({ Seite, flag, seo, metadata, erwartet }) => {
  it("zeigt die Seite nur mit ihrem Flag", () => {
    jest.mocked(useFeatureFlagRedirect).mockReturnValue({ isLoading: false, isAllowed: false })
    const { container, rerender } = render(<Seite />)
    expect(container).toBeEmptyDOMElement()

    jest.mocked(useFeatureFlagRedirect).mockImplementation((key) => ({ isLoading: false, isAllowed: key === flag }))
    rerender(<Seite />)
    expect(screen.getByRole("heading", { level: 1 })).toBeInTheDocument()
  })

  it("ist nur mit ihrem Flag für Suchmaschinen freigegeben", async () => {
    jest.mocked(getFeatureFlagsForSEO).mockResolvedValue(AUS)
    expect((await metadata()).robots).toEqual(privateNoindexMetadata.robots)

    jest.mocked(getFeatureFlagsForSEO).mockResolvedValue({ ...AUS, [seo]: true })
    expect(await metadata()).toEqual(erwartet)
  })
})
