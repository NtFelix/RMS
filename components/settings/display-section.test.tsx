import { render, screen } from "@testing-library/react"
import { useFeatureFlagEnabled } from "posthog-js/react"
import DisplaySection from "./display-section"

jest.mock("posthog-js/react", () => ({ useFeatureFlagEnabled: jest.fn() }))
jest.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: jest.fn() }), toast: jest.fn() }))

describe("DisplaySection", () => {
  beforeEach(() => jest.mocked(useFeatureFlagEnabled).mockReturnValue(true))

  it("bietet nur die Navigationseinstellung an, die noch wirkt", () => {
    render(<DisplaySection />)

    expect(screen.getByRole("switch", { name: "Beschriftung der Navigation anzeigen" })).toBeInTheDocument()
    expect(screen.queryByText("Ausgeklappt")).not.toBeInTheDocument()
    expect(screen.queryByText("Eingeklappt")).not.toBeInTheDocument()
  })

  it("stapelt die Design-Optionen in schmalen Karten", () => {
    render(<DisplaySection />)

    const options = screen.getByRole("button", { name: "Dunkler Modus auswählen" }).parentElement
    expect(options).toHaveClass("grid-cols-1", "@sm:grid-cols-3")
    expect(options?.parentElement).toHaveClass("@container")
  })
})
