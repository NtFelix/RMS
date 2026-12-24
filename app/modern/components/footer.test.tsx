import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { useFeatureFlagEnabled } from "posthog-js/react"
import { ROUTES } from "@/lib/constants"
import { trackFooterLinkClicked } from "@/lib/posthog-landing-events"
import Footer from "./footer"
import szene from "./footer-szene/szene.json"

jest.mock("posthog-js/react", () => ({ useFeatureFlagEnabled: jest.fn() }))
jest.mock("@/lib/posthog-landing-events", () => ({
  trackFooterLinkClicked: jest.fn(),
  trackFooterSocialClicked: jest.fn(),
}))

describe("Footer", () => {
  beforeEach(() => {
    jest.clearAllMocks()
    jest.mocked(useFeatureFlagEnabled).mockReturnValue(false)
  })

  it("zeigt Funktionen, Ressourcen und die rechtlichen Links", () => {
    render(<Footer />)
    const footer = within(screen.getByRole("contentinfo"))
    expect(footer.getByRole("link", { name: "Betriebskosten" })).toHaveAttribute("href", ROUTES.FEATURES_BETRIEBSKOSTEN)
    expect(footer.getByRole("link", { name: "MCP-Server" })).toHaveAttribute("href", ROUTES.FEATURES_MCP_SERVER)
    expect(footer.getByRole("link", { name: "API" })).toHaveAttribute("href", ROUTES.FEATURES_API)
    expect(footer.getByRole("link", { name: "Datenschutz" })).toHaveAttribute("href", ROUTES.PRIVACY)
    expect(footer.getByRole("link", { name: "AGB" })).toHaveAttribute("href", ROUTES.TERMS)
    expect(footer.getByRole("link", { name: "Impressum" })).toHaveAttribute("href", ROUTES.IMPRESSUM)
    expect(footer.queryByText("Mietevo für")).not.toBeInTheDocument()
  })

  it("zeigt die Lösungen nur mit Feature-Flag", () => {
    jest.mocked(useFeatureFlagEnabled).mockReturnValue(true)
    render(<Footer />)
    expect(screen.getByRole("link", { name: "Privatvermieter" })).toBeInTheDocument()
  })

  it("meldet Klicks auf rechtliche Links", async () => {
    render(<Footer />)
    const link = screen.getByRole("link", { name: "Impressum" })
    link.addEventListener("click", (e) => e.preventDefault())
    await userEvent.click(link)
    expect(trackFooterLinkClicked).toHaveBeenCalledWith("Impressum", "rechtliches", ROUTES.IMPRESSUM)
  })

  it("blendet die Szene für Screenreader aus und lässt jeden Schornstein rauchen", () => {
    render(<Footer />)
    const bild = screen.getByTestId("footer-szene")
    expect(bild).toHaveAttribute("aria-hidden", "true")
    expect(within(bild).queryAllByRole("link", { hidden: true })).toHaveLength(0)
    for (const kachel of bild.children) {
      expect(kachel.querySelectorAll('[style*="--versatz"]')).toHaveLength(szene.schornsteine.length)
    }
  })
})
