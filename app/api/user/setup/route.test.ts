/**
 * @jest-environment node
 */
import { NextResponse, type NextRequest } from "next/server"
import { GET, POST } from "./route"
import { getBillingAddress, updateBillingAddress } from "@/app/user-billing-actions"
import { getStripeZugriff } from "@/lib/server/organisation-abo"
import { requireAuthenticatedUserForApi } from "@/lib/server/route-access"

jest.mock("@/lib/supabase-server", () => ({ createSupabaseServerClient: jest.fn() }))
jest.mock("@/lib/server/organisation-abo", () => ({ getStripeZugriff: jest.fn() }))
jest.mock("@/lib/server/route-access", () => ({ requireAuthenticatedUserForApi: jest.fn() }))
jest.mock("@/app/user-billing-actions", () => ({ getBillingAddress: jest.fn(), updateBillingAddress: jest.fn() }))

const auth = requireAuthenticatedUserForApi as jest.Mock
const updateAddress = updateBillingAddress as jest.Mock
const stripeZugriff = getStripeZugriff as jest.Mock
const updateUser = jest.fn()
const updateProfile = jest.fn()
const updateProfileFilter = jest.fn()
let profile: Record<string, unknown>

const address = { line1: "Musterweg 1", postalCode: "12345", city: "Musterstadt" }
const name = { firstName: "Maria", lastName: "Mustermann" }

// The Request of jest.setup.js cannot read a body. The route only needs json(), which rejects for invalid JSON
const post = (body: unknown) =>
  POST({ json: async () => JSON.parse(typeof body === "string" ? body : JSON.stringify(body)) } as NextRequest)

beforeEach(() => {
  jest.clearAllMocks()
  jest.spyOn(console, "error").mockImplementation(() => {})
  profile = { setup_completed: false }
  stripeZugriff.mockResolvedValue({ customerId: "cus_test" })
  updateUser.mockResolvedValue({ error: null })
  updateAddress.mockResolvedValue({ success: true })
  updateProfileFilter.mockResolvedValue({ error: null })
  updateProfile.mockReturnValue({ eq: updateProfileFilter })
  auth.mockResolvedValue({
    user: { id: "user-1", user_metadata: { first_name: "Maria" } },
    supabase: {
      auth: { updateUser },
      from: () => ({
        select: () => ({ eq: () => ({ single: () => Promise.resolve({ data: profile, error: null }) }) }),
        update: updateProfile,
      }),
    },
  })
})

afterEach(() => jest.restoreAllMocks())

describe("/api/user/setup", () => {
  it("weist nicht angemeldete Anfragen ab, ohne etwas zu schreiben", async () => {
    auth.mockResolvedValue(NextResponse.json({ error: "Unauthorized" }, { status: 401 }))
    expect((await GET()).status).toBe(401)
    expect((await post(name)).status).toBe(401)
    expect(updateUser).not.toHaveBeenCalled()
  })

  it("GET liefert den Stand auch, wenn die Anschrift nicht ladbar ist", async () => {
    ;(getBillingAddress as jest.Mock).mockResolvedValue({ error: "Stripe" })
    expect(await (await GET()).json()).toEqual({
      setupCompleted: false, stripeCustomerId: "cus_test", firstName: "Maria", lastName: "", billingAddress: null,
    })
  })

  it("speichert Name und Anschrift der angemeldeten Person", async () => {
    const response = await post({ firstName: " Maria ", lastName: "Mustermann", address: { ...address, line2: "Hinterhaus", country: "AT" } })
    expect(await response.json()).toEqual({ success: true, skipped: false, addressSaved: true })
    expect(updateUser).toHaveBeenCalledWith({ data: { first_name: "Maria", last_name: "Mustermann" } })
    expect(stripeZugriff).toHaveBeenCalledWith("verwalten")
    expect(updateAddress).toHaveBeenCalledWith("cus_test", {
      name: "Maria Mustermann",
      address: { line1: "Musterweg 1", line2: "Hinterhaus", city: "Musterstadt", state: null, postal_code: "12345", country: "AT" },
    })
    expect(updateProfile).toHaveBeenCalledWith({ setup_completed: true })
    expect(updateProfileFilter).toHaveBeenCalledWith("id", "user-1")
  })

  it("meldet, wenn die Anschrift nicht gespeichert wurde, schließt die Einrichtung aber ab", async () => {
    updateAddress.mockResolvedValue({ success: false, error: "Stripe" })
    const response = await post({ ...name, address })
    expect(response.status).toBe(200)
    expect(await response.json()).toMatchObject({ addressSaved: false })
    expect(updateProfile).toHaveBeenCalled()
  })

  // The billing address belongs to the organisation: only its owner may write it
  it.each([
    ["ein anderes Mitglied", () => stripeZugriff.mockResolvedValue(null)],
    ["einen fehlgeschlagenen Abruf", () => stripeZugriff.mockRejectedValue(new Error("timeout"))],
  ])("schließt die Einrichtung ohne Anschrift ab für %s", async (_title, arrange) => {
    arrange()
    expect((await post({ ...name, address })).status).toBe(200)
    expect(updateAddress).not.toHaveBeenCalled()
    expect(updateProfile).toHaveBeenCalledWith({ setup_completed: true })
    expect(await (await GET()).json()).toMatchObject({ stripeCustomerId: null, billingAddress: null })
  })

  it("schließt beim Überspringen nur die Einrichtung ab", async () => {
    const response = await post({ skipSetup: true, ...name, address })
    expect(await response.json()).toMatchObject({ skipped: true })
    expect(updateUser).not.toHaveBeenCalled()
    expect(updateAddress).not.toHaveBeenCalled()
    expect(updateProfile).toHaveBeenCalledWith({ setup_completed: true })
  })

  it.each([
    ["kein JSON", "{"],
    ["leerer Body", {}],
    ["fehlender Nachname", { firstName: "Maria" }],
    ["Name nur aus Leerzeichen", { firstName: "  ", lastName: "Mustermann" }],
    ["zu langer Name", { firstName: "a".repeat(101), lastName: "Mustermann" }],
    ["Anschrift ohne Straße", { ...name, address: { ...address, line1: undefined } }],
    ["Anschrift ohne PLZ", { ...name, address: { ...address, postalCode: undefined } }],
    ["Anschrift ohne Ort", { ...name, address: { ...address, city: undefined } }],
    ["leere Anschrift", { ...name, address: { line1: "", postalCode: "", city: "" } }],
    ["ungültiges Land", { ...name, address: { ...address, country: "Deutschland" } }],
  ])("lehnt ab: %s", async (_title, body) => {
    expect((await post(body)).status).toBe(400)
    expect(updateUser).not.toHaveBeenCalled()
    expect(updateAddress).not.toHaveBeenCalled()
    expect(updateProfile).not.toHaveBeenCalled()
  })

  it("schließt die Einrichtung nicht ab, wenn der Name nicht gespeichert wurde", async () => {
    updateUser.mockResolvedValue({ error: new Error("auth") })
    expect((await post({ ...name, address })).status).toBe(500)
    expect(updateProfile).not.toHaveBeenCalled()
  })
})
