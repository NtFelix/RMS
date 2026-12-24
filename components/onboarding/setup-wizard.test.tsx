import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { TOUR_STEPS, getTourSteps } from "@/constants/onboarding-steps"
import { useOnboardingStore } from "@/hooks/use-onboarding-store"
import { SetupWizard, type SetupData } from "./setup-wizard"

const capture = jest.fn()
const toast = jest.fn()
jest.mock("posthog-js/react", () => ({ usePostHog: () => ({ capture }) }))
jest.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast }) }))

const fetchMock = jest.fn()
const reply = (body: unknown, ok = true) => ({ ok, status: ok ? 200 : 500, json: async () => body })
const savedBody = () => JSON.parse(fetchMock.mock.calls.find(([url]) => url === "/api/user/setup")![1].body)

const newUser: SetupData = { stripeCustomerId: "cus_test", firstName: "", lastName: "", billingAddress: null }

function setup(data: Partial<SetupData> = {}) {
  const onComplete = jest.fn()
  render(<SetupWizard isOpen initialData={{ ...newUser, ...data }} onComplete={onComplete} />)
  return { user: userEvent.setup(), onComplete }
}

beforeEach(() => {
  jest.clearAllMocks()
  fetchMock.mockReset().mockResolvedValue(reply({ success: true, addressSaved: true }))
  global.fetch = fetchMock as unknown as typeof fetch
  useOnboardingStore.setState({ isActive: false, currentStepIndex: 0, steps: TOUR_STEPS, resume: null })
})

describe("SetupWizard", () => {
  it("speichert Name und Anschrift und startet auf Wunsch die Einführung", async () => {
    const { user, onComplete } = setup()
    await user.click(screen.getByRole("button", { name: "Jetzt starten" }))
    expect(screen.getByLabelText("Vorname")).toHaveFocus()
    await user.type(screen.getByLabelText("Vorname"), " Maria ")
    await user.type(screen.getByLabelText("Nachname"), "Mustermann{Enter}")
    await user.type(screen.getByLabelText("Straße und Hausnummer"), "Musterweg 1")
    await user.type(screen.getByLabelText("PLZ"), "12345")
    await user.type(screen.getByLabelText("Ort"), "Musterstadt")
    await user.click(screen.getByRole("button", { name: "Speichern" }))

    await user.click(await screen.findByRole("button", { name: "Einführung starten" }))
    expect(savedBody()).toEqual({
      firstName: "Maria",
      lastName: "Mustermann",
      address: { line1: "Musterweg 1", postalCode: "12345", city: "Musterstadt", line2: null, country: "DE" },
    })
    expect(onComplete).toHaveBeenCalledTimes(1)
    expect(useOnboardingStore.getState().isActive).toBe(true)
    expect(toast).not.toHaveBeenCalled()
  })

  it("lässt sich ohne Angaben auf später verschieben", async () => {
    const { user } = setup()
    await user.click(screen.getByRole("button", { name: "Später einrichten" }))
    expect(await screen.findByText("Möchten Sie eine kurze Einführung?")).toBeInTheDocument()
    expect(savedBody()).toEqual({ skipSetup: true })
  })

  it("verlangt beide Namen, bevor es weitergeht", async () => {
    const { user } = setup({ firstName: "Maria" })
    await user.click(screen.getByRole("button", { name: "Jetzt starten" }))
    await user.click(screen.getByRole("button", { name: "Weiter" }))
    const lastName = screen.getByLabelText("Nachname")
    expect(lastName).toBeInvalid()
    expect(lastName).toHaveFocus()
    expect(lastName).toHaveAccessibleDescription("Bitte geben Sie Ihren Nachnamen ein.")
    expect(screen.getByLabelText("Vorname")).toBeValid()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it("nimmt die Anschrift nur ganz oder gar nicht an", async () => {
    const { user } = setup({ firstName: "Maria", lastName: "Mustermann" })
    await user.click(screen.getByRole("button", { name: "Jetzt starten" }))
    await user.click(screen.getByRole("button", { name: "Weiter" }))
    await user.type(screen.getByLabelText("PLZ"), "123")
    await user.click(screen.getByRole("button", { name: "Speichern" }))
    expect(screen.getByText("Die PLZ hat 5 Ziffern.")).toBeInTheDocument()
    expect(screen.getByLabelText("Straße und Hausnummer")).toHaveFocus()
    expect(screen.getByLabelText("Ort")).toBeInvalid()
    expect(fetchMock).not.toHaveBeenCalled()

    await user.clear(screen.getByLabelText("PLZ"))
    await user.click(screen.getByRole("button", { name: "Speichern" }))
    await screen.findByText("Möchten Sie eine kurze Einführung?")
    expect(savedBody()).toEqual({ firstName: "Maria", lastName: "Mustermann" })
  })

  it("behält Land und Adresszusatz einer gespeicherten Anschrift", async () => {
    const { user } = setup({
      firstName: "Maria",
      lastName: "Mustermann",
      billingAddress: { address: { line1: "Beispielgasse 2", line2: "Tür 4", city: "Beispielstadt", postal_code: "1010", country: "AT" } },
    })
    await user.click(screen.getByRole("button", { name: "Jetzt starten" }))
    await user.click(screen.getByRole("button", { name: "Weiter" }))
    await user.click(screen.getByRole("button", { name: "Speichern" }))
    await screen.findByText("Möchten Sie eine kurze Einführung?")
    expect(savedBody().address).toEqual({
      line1: "Beispielgasse 2", line2: "Tür 4", city: "Beispielstadt", postalCode: "1010", country: "AT",
    })
  })

  it("fragt ohne Stripe-Kunden nicht nach einer Anschrift, die nirgends gespeichert würde", async () => {
    const { user } = setup({ stripeCustomerId: null, firstName: "Maria", lastName: "Mustermann" })
    expect(screen.queryByText("Ihre Anschrift")).toBeNull()
    await user.click(screen.getByRole("button", { name: "Jetzt starten" }))
    await user.click(screen.getByRole("button", { name: "Speichern" }))
    expect(await screen.findByText("Möchten Sie eine kurze Einführung?")).toBeInTheDocument()
  })

  it("sagt, wenn nur die Anschrift nicht gespeichert wurde", async () => {
    fetchMock.mockResolvedValue(reply({ success: true, addressSaved: false }))
    const { user } = setup()
    await user.click(screen.getByRole("button", { name: "Später einrichten" }))
    await screen.findByText("Möchten Sie eine kurze Einführung?")
    expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: "Anschrift nicht gespeichert" }))
  })

  it("behält die Eingaben, wenn das Speichern fehlschlägt", async () => {
    const error = jest.spyOn(console, "error").mockImplementation(() => {})
    fetchMock.mockResolvedValue(reply({}, false))
    const { user, onComplete } = setup({ stripeCustomerId: null, firstName: "Maria", lastName: "Mustermann" })
    await user.click(screen.getByRole("button", { name: "Jetzt starten" }))
    await user.click(screen.getByRole("button", { name: "Speichern" }))
    await waitFor(() => expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: "Speichern fehlgeschlagen" })))
    expect(screen.getByLabelText("Vorname")).toHaveValue("Maria")
    expect(screen.getByRole("button", { name: "Speichern" })).toBeEnabled()
    expect(onComplete).not.toHaveBeenCalled()
    error.mockRestore()
  })

  it("merkt sich, wenn die Einführung abgelehnt wird", async () => {
    const { user, onComplete } = setup()
    await user.click(screen.getByRole("button", { name: "Später einrichten" }))
    await user.click(await screen.findByRole("button", { name: "Selbst entdecken" }))
    expect(fetchMock).toHaveBeenCalledWith("/api/user/onboarding", { method: "POST" })
    expect(capture).toHaveBeenCalledWith("mietevo_web_product_guide", expect.objectContaining({ mode: "declined" }))
    expect(useOnboardingStore.getState().isActive).toBe(false)
    expect(onComplete).toHaveBeenCalledTimes(1)
  })

  it("bietet keine Einführung an, wenn es für die Rolle nichts zu zeigen gibt", async () => {
    useOnboardingStore.setState({ steps: getTourSteps(new Set()) })
    const { user, onComplete } = setup()
    await user.click(screen.getByRole("button", { name: "Später einrichten" }))
    await waitFor(() => expect(onComplete).toHaveBeenCalledTimes(1))
    expect(screen.queryByText("Möchten Sie eine kurze Einführung?")).toBeNull()
  })
})
