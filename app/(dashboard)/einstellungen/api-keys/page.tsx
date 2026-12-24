import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { getAccessibleHaeuserIds } from "@/lib/object-scope";

import ApiKeysSection from "@/components/settings/api-keys-section";
import { normalizePermissions } from "@/components/settings/api-keys/permissions";

export default async function ApiKeysPage() {
  // The tab is gated by the org-wide flag only: members may open the page to see their own requests.
  // canRequest/canApprove below only decide which controls are rendered; the RPCs check both rights themselves.
  const supabase = await createSupabaseServerClient();
  const { data: orgData } = await supabase
    .from("Organisation")
    .select("id, api_zugriff_aktiviert")
    .single();

  if (!orgData?.api_zugriff_aktiviert) {
    redirect("/einstellungen/profil");
  }

  // check_permission is the same function the request/approve RPCs use, so the UI cannot disagree with them.
  const [{ data: userData }, { data: canRequest }, { data: canApprove }, accessibleHouseIds] = await Promise.all([
    supabase.auth.getUser(),
    supabase.rpc("check_permission", { p_modul: "api_keys", p_aktion: "anfragen" }),
    supabase.rpc("check_permission", { p_modul: "api_keys", p_aktion: "genehmigen" }),
    getAccessibleHaeuserIds(),
  ]);

  const housesQuery = supabase.from("Haeuser").select("id, name, ort").order("name");
  const [{ data: houses, error: housesError }, { data: effective, error: effectiveError }] = await Promise.all([
    accessibleHouseIds === null ? housesQuery : housesQuery.in("id", accessibleHouseIds),
    supabase.rpc("get_effective_berechtigungen", {
      p_user_id: userData?.user?.id,
      p_organisation_id: orgData.id,
    }),
  ]);
  if (housesError) console.error("API-Keys: Häuser konnten nicht geladen werden:", housesError);
  if (effectiveError) console.error("API-Keys: eigene Rechte konnten nicht geladen werden:", effectiveError);

  return (
    <ApiKeysSection
      currentUserId={userData?.user?.id ?? null}
      canRequest={canRequest === true}
      canApprove={canApprove === true}
      ownPermissions={effective?.all === true ? null : normalizePermissions(effective)}
      houses={houses ?? []}
      ownHouseIds={accessibleHouseIds}
    />
  );
}
