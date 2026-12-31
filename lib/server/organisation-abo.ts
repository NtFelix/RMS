import { cache } from "react"
import { createSupabaseServerClient } from "@/lib/supabase-server"
import { fetchOrganisationAbo } from "@/lib/organisation-abo"
import type { OrganisationAbo } from "@/types/supabase"

/** Abo der aktiven Organisation, pro Request nur einmal geladen. Wirft bei einem Fehler. */
export const getOrganisationAbo = cache(async (): Promise<OrganisationAbo | null> => {
  const supabase = await createSupabaseServerClient()
  const { data: { user }, error } = await supabase.auth.getUser()
  if (error && error.name !== "AuthSessionMissingError") {
    throw error
  }
  if (!user) return null
  return fetchOrganisationAbo(supabase)
})

/** Stripe-Kennungen der Organisation. RLS liefert die Zeile nur mit billing:ansehen. */
const getStripeKennungen = cache(async (organisationId: string) => {
  const supabase = await createSupabaseServerClient()
  const { data, error } = await supabase
    .from("Organisation_Abos")
    .select("stripe_customer_id, stripe_subscription_id")
    .eq("organisation_id", organisationId)
    .maybeSingle()
  if (error) throw error
  return {
    customerId: (data?.stripe_customer_id ?? null) as string | null,
    subscriptionId: (data?.stripe_subscription_id ?? null) as string | null,
  }
})

export interface StripeZugriff {
  abo: OrganisationAbo
  customerId: string | null
  subscriptionId: string | null
}

/**
 * `null`, wenn das Recht fehlt. Wirft bei einem Fehler.
 * `geladen`: ein schon geladenes Abo (außerhalb von Server Components dedupliziert `cache()` nicht).
 */
export async function getStripeZugriff(
  aktion: "ansehen" | "verwalten",
  geladen?: OrganisationAbo | null,
): Promise<StripeZugriff | null> {
  const abo = geladen === undefined ? await getOrganisationAbo() : geladen
  const erlaubt = aktion === "verwalten" ? abo?.darf_verwalten : abo?.darf_ansehen
  if (!abo || erlaubt !== true) return null
  return { abo, ...(await getStripeKennungen(abo.organisation_id)) }
}
