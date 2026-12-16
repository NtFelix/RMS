import { NextRequest, NextResponse } from "next/server";
import { unstable_rethrow } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { NO_CACHE_HEADERS } from "@/lib/constants/http";
import { apiPermissionErrorResponse } from "@/lib/api-permission-response";
import {
  ApiKeyUsageConfigError,
  type ApiKeyUsageBucketRow,
  buildApiKeyUsageReport,
  fetchApiKeyUsageBuckets,
  parseApiKeyUsageRange,
  type ApiKeyUsageKeyInput,
} from "@/lib/api-key-usage";

/**
 * GET /api/einstellungen/api-keys/nutzung?date_from&date_to&granularity (GH-1873)
 *
 * Nutzungsauswertung je API-Key. Die Organisation wird serverseitig ermittelt (current_organisation_id), Query-Parameter
 * können sie nicht überschreiben. Ohne das Recht zur API-Key-Verwaltung antwortet die Route mit 403.
 */
export async function GET(request: NextRequest) {
  try {
    const supabase = await createSupabaseServerClient();
    const { data: userData, error: userError } = await supabase.auth.getUser();
    if (userError || !userData?.user) {
      return NextResponse.json({ error: "Nicht authentifiziert" }, { status: 401, headers: NO_CACHE_HEADERS });
    }

    try {
      const { requireApiPermission } = await import("@/lib/api-permissions");
      await requireApiPermission("api_keys", "verwalten");
    } catch (error) {
      unstable_rethrow(error);
      const denied = apiPermissionErrorResponse(error);
      if (denied) return denied;
      throw error;
    }

    const range = parseApiKeyUsageRange(request.nextUrl.searchParams);
    if (!range.ok) {
      return NextResponse.json({ error: range.error }, { status: 400, headers: NO_CACHE_HEADERS });
    }

    const { data: orgId, error: orgError } = await supabase.rpc("current_organisation_id");
    if (orgError) {
      console.error("Error in current_organisation_id RPC (api key usage):", orgError);
      return NextResponse.json({ error: "Ein interner Serverfehler ist aufgetreten." }, { status: 500, headers: NO_CACHE_HEADERS });
    }
    if (!orgId || typeof orgId !== "string") {
      return NextResponse.json({ error: "No active organization found" }, { status: 400, headers: NO_CACHE_HEADERS });
    }

    const { data: keysData, error: keysError } = await supabase.rpc("api_keys_liste");
    if (keysError) {
      console.error("Error in api_keys_liste RPC (api key usage):", keysError);
      return NextResponse.json({ error: "Ein interner Serverfehler ist aufgetreten." }, { status: 500, headers: NO_CACHE_HEADERS });
    }
    const keys: ApiKeyUsageKeyInput[] = (Array.isArray(keysData) ? keysData : []).map((k: Record<string, unknown>) => ({
      id: String(k.id),
      name: typeof k.name === "string" ? k.name : "",
      key_prefix: typeof k.key_prefix === "string" ? k.key_prefix : null,
      status: typeof k.status === "string" ? k.status : "",
    }));

    let buckets: ApiKeyUsageBucketRow[];
    try {
      buckets = await fetchApiKeyUsageBuckets({
        orgId,
        dateFrom: range.dateFrom,
        dateTo: range.dateTo,
        granularity: range.granularity,
      });
    } catch (error) {
      if (error instanceof ApiKeyUsageConfigError) {
        console.error("API key usage endpoint is not configured");
        return NextResponse.json({ error: "Nutzungsauswertung ist nicht konfiguriert." }, { status: 500, headers: NO_CACHE_HEADERS });
      }
      return NextResponse.json({ error: "Failed to fetch analytics data" }, { status: 502, headers: NO_CACHE_HEADERS });
    }

    return NextResponse.json(
      {
        date_from: range.dateFrom,
        date_to: range.dateTo,
        granularity: range.granularity,
        keys: buildApiKeyUsageReport(keys, buckets, orgId, range.granularity),
      },
      { headers: NO_CACHE_HEADERS }
    );
  } catch (error) {
    unstable_rethrow(error);
    console.error("Exception in GET /api/einstellungen/api-keys/nutzung:", error);
    return NextResponse.json({ error: "Ein interner Serverfehler ist aufgetreten." }, { status: 500, headers: NO_CACHE_HEADERS });
  }
}
