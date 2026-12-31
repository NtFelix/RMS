import { render } from "@testing-library/react"
import { useSubscriptionUser } from "@/hooks/use-subscription-user"
import PricingPage from "./pricing-content"

const mockAuthFlow = jest.fn()
jest.mock("@/hooks/use-subscription-user", () => ({ useSubscriptionUser: jest.fn() }))
// Wie im echten Hook entsteht handleAuthFlow bei jedem Render neu
jest.mock("@/hooks/use-subscription-checkout", () => ({
  useSubscriptionCheckout: () => ({ isProcessingCheckout: false, handleAuthFlow: (...args: unknown[]) => mockAuthFlow(...args) }),
}))
jest.mock("@/hooks/use-auth-redirect-handler", () => ({ useAuthRedirects: jest.fn() }))
jest.mock("@/components/auth/email-verification-notifier", () => ({ EmailVerificationNotifier: () => null }))
jest.mock("@/app/modern/components/preis-geschichte", () => ({ __esModule: true, default: () => null }))

const nutzer = (daten: object) => jest.mocked(useSubscriptionUser).mockReturnValue({ user: null, profile: null, isLoading: false, ...daten } as ReturnType<typeof useSubscriptionUser>)

beforeEach(() => {
  jest.clearAllMocks()
  window.history.replaceState({}, "", "/preise?priceId=price_basis&utm_source=mail")
})

it("startet nach der Anmeldung genau einmal den Checkout für den Tarif aus der Adresse", () => {
  const user = { id: "nutzer" }
  const profile = { id: "nutzer" }
  nutzer({ user, profile })
  const { rerender } = render(<PricingPage />)
  rerender(<PricingPage />)
  expect(mockAuthFlow.mock.calls).toEqual([[user, profile, "price_basis", "/preise", `${window.location.origin}/preise`]])
  expect(window.location.search).toBe("?utm_source=mail")
})

it.each([["ohne Anmeldung", {}], ["solange das Profil lädt", { user: { id: "nutzer" } }]])("wartet %s und behält den Tarif in der Adresse", (_, daten) => {
  nutzer(daten)
  render(<PricingPage />)
  expect(mockAuthFlow).not.toHaveBeenCalled()
  expect(window.location.search).toContain("priceId=price_basis")
})
