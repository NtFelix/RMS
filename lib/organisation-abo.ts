import type { SupabaseClient } from "@supabase/supabase-js"
import type { OrganisationAbo } from "@/types/supabase"

export const NUR_INHABER_MELDUNG = "Nur der Inhaber der Organisation kann das Abo verwalten."

export function isAboAktiv(status: string | null | undefined): boolean {
  return status === "active" || status === "trialing"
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
