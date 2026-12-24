import { render, screen } from "@testing-library/react"
import SubscriptionPaymentHistory from "./subscription-payment-history"
import SubscriptionPaymentMethods from "./subscription-payment-methods"

const mockToast = { toast: jest.fn() }
jest.mock("@/hooks/use-toast", () => ({ useToast: () => mockToast }))
jest.mock("@/utils/supabase/client", () => ({
  createClient: () => ({ auth: { getUser: async () => ({ data: { user: null } }) } }),
}))

const profile = { id: "user-1", stripe_customer_id: "cus_test" }
const originalFetch = global.fetch

function mockFetch(data: unknown) {
  global.fetch = jest.fn().mockResolvedValue({ ok: true, json: async () => data }) as unknown as typeof fetch
}

afterEach(() => {
  global.fetch = originalFetch
})

describe("Abo: Rechnungen und Zahlungsmethoden", () => {
  it("zeigt die Rechnung und benennt den Knopf zum Neuladen", async () => {
    mockFetch({
      invoices: [
        {
          id: "in_1",
          number: "TEST-0001",
          status: "open",
          amount_due: 29900,
          currency: "eur",
          created: 1790000000,
          due_date: null,
          hosted_invoice_url: "https://example.com/rechnung",
          invoice_pdf: "https://example.com/rechnung.pdf",
          description: null,
          lines: [],
        },
      ],
    })
    render(<SubscriptionPaymentHistory profile={profile} />)

    const number = await screen.findByText("TEST-0001")
    expect(screen.getByRole("button", { name: "Ansehen" })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "PDF" })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Rechnungen neu laden" })).toBeEnabled()
    // Der Umbruch hängt an diesem Attribut von Radix. Fällt es weg, schneiden schmale Karten Beträge ab.
    expect(number.closest("[data-radix-scroll-area-viewport]")).not.toBeNull()
  })

  it("zeigt die Karte und benennt den Knopf zum Neuladen", async () => {
    mockFetch({
      payment_methods: [
        {
          id: "pm_1",
          created: 1790000000,
          billing_details: { name: "Erika Beispiel" },
          card: { brand: "mastercard", last4: "4242", funding: "credit", exp_month: 4, exp_year: 2029 },
        },
      ],
    })
    render(<SubscriptionPaymentMethods profile={profile} />)

    expect(await screen.findByText(/4242/)).toBeInTheDocument()
    expect(screen.getByText("Erika Beispiel")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Zahlungsmethoden neu laden" })).toBeEnabled()
  })
})
