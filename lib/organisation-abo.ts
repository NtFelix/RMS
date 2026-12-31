import type { SupabaseClient } from "@supabase/supabase-js"
import type { OrganisationAbo } from "@/types/supabase"

export const NUR_INHABER_MELDUNG = "Nur der Inhaber der Organisation kann das Abo verwalten."

export function isAboAktiv(status: string | null | undefined): boolean {
  return status === "active" || status === "trialing"
}

/**
 * Nach einem Inhaberwechsel endet ein bezahltes Abo zum Periodenende, bis der neue Inhaber es mit seiner
 * eigenen Zahlungsmethode fortsetzt. Liefert dieses Ende, wenn der Nutzer dieser Inhaber ist.
 */
export function getEndeNachInhaberwechsel(abo: OrganisationAbo | null): string | null {
  if (!abo?.darf_verwalten || !abo.inhaberwechsel_am) return null
  if (!abo.stripe_cancel_at_period_end || !isAboAktiv(abo.stripe_subscription_status)) return null
  return abo.stripe_current_period_end
}

/**
 * Abo der aktiven Organisation, nur mit dem Server-Client (im Browser: getOrganisationAboAction).
 * `null`: kein aktives Mitglied.
 * Wirft bei einem Fehler, damit ein fehlgeschlagener Abruf nie als "kein Limit" durchgeht.
 */
export async function fetchOrganisationAbo(supabase: SupabaseClient): Promise<OrganisationAbo | null> {
  const { data, error } = await supabase.rpc("get_organisation_abo")
  if (error) throw error
  return (data as OrganisationAbo[] | null)?.[0] ?? null
}
