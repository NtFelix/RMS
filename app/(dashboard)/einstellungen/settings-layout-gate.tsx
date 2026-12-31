// Request-time reads live here so layout.tsx is a static shell. This gate loads the
// organisation flag and the admin/permission checks on each request and renders
// SettingsLayoutClient; children are passed through that client layout. The gate does not stop
// the pages from rendering, so every settings page checks access itself.
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { isOrgAdminOrOwner, hasPermission } from "@/lib/permissions";
import { getOrganisationAbo } from "@/lib/server/organisation-abo";
import { SettingsLayoutClient } from "./settings-layout-client";

export async function SettingsLayoutGate({ children }: { children: React.ReactNode }) {
  const supabase = await createSupabaseServerClient();
  const [{ data: orgData }, isAdminOrOwner, canManagePermission, abo] = await Promise.all([
    supabase
      .from("Organisation")
      .select("api_zugriff_aktiviert")
      .single(),
    isOrgAdminOrOwner(),
    hasPermission("organisation", "verwalten"),
    getOrganisationAbo().catch((error) => {
      console.error("Error fetching organisation subscription:", error);
      return null;
    }),
  ]);

  const apiZugriffAktiviert = orgData?.api_zugriff_aktiviert ?? false;
  const canManageOrg = isAdminOrOwner || canManagePermission;

  return (
    <SettingsLayoutClient
      apiZugriffAktiviert={apiZugriffAktiviert}
      canManageOrg={canManageOrg}
      canExportData={isAdminOrOwner}
      canViewAbo={abo?.darf_ansehen === true}
    >
      {children}
    </SettingsLayoutClient>
  );
}
