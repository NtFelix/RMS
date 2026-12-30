"use server"

// Nur der Server kennt die aktive Organisation: ihr Cookie ist HttpOnly, der Browser-Client sendet es
// nicht und bekäme Abo, Wohnungszahl und Speicher der eigenen Organisation.

import { createSupabaseServerClient } from "@/lib/supabase-server"
import { getOrganisationAbo } from "@/lib/server/organisation-abo"
import type { OrganisationAbo } from "@/types/supabase"

export async function getOrganisationAboAction(): Promise<OrganisationAbo | null> {
  return getOrganisationAbo()
}

export async function getApartmentUsageAction(): Promise<{ count: number; abo: OrganisationAbo | null }> {
  const supabase = await createSupabaseServerClient()
  const [{ count, error }, abo] = await Promise.all([
    supabase.from("Wohnungen").select("*", { count: "exact", head: true }),
    getOrganisationAbo(),
  ])
  if (error) throw error
  return { count: count || 0, abo }
}

/** Vorberechnete Speichernutzung der aktiven Organisation in Bytes. */
export async function getStorageUsageAction(): Promise<number> {
  const supabase = await createSupabaseServerClient()
  const { data, error } = await supabase.rpc("calculate_storage_usage")
  if (error) throw error
  return Number(data) || 0
}
