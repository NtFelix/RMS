import type { OrganisationAbo } from "@/types/supabase"
import { getEndeNachInhaberwechsel } from "./organisation-abo"

const ENDE = "2027-01-28T10:00:00+00:00"
const abo: OrganisationAbo = {
  organisation_id: "org-1",
  stripe_subscription_status: "active",
  stripe_price_id: "price_1",
  stripe_current_period_end: ENDE,
  stripe_cancel_at_period_end: true,
  darf_ansehen: true,
  darf_verwalten: true,
  inhaberwechsel_am: "2026-12-28T10:00:00+00:00",
}

describe("getEndeNachInhaberwechsel", () => {
  it("nennt dem neuen Inhaber das Ende, auch in der Testphase", () => {
    expect(getEndeNachInhaberwechsel(abo)).toBe(ENDE)
    expect(getEndeNachInhaberwechsel({ ...abo, stripe_subscription_status: "trialing" })).toBe(ENDE)
  })

  it.each<[string, Partial<OrganisationAbo>]>([
    ["anderes Mitglied", { darf_verwalten: false }],
    ["selbst gekündigt, kein Inhaberwechsel", { inhaberwechsel_am: null }],
    ["Datenbank noch ohne die Spalte", { inhaberwechsel_am: undefined }],
    ["Abo fortgesetzt", { stripe_cancel_at_period_end: false }],
    ["Abo beendet", { stripe_subscription_status: "canceled" }],
  ])("kein Hinweis: %s", (_fall, abweichung) => {
    expect(getEndeNachInhaberwechsel({ ...abo, ...abweichung })).toBeNull()
  })

  it("kein Hinweis ohne Abo-Daten", () => {
    expect(getEndeNachInhaberwechsel(null)).toBeNull()
  })
})
