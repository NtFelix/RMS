import { NextResponse } from 'next/server';
import { unstable_rethrow } from 'next/navigation';
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { NO_CACHE_HEADERS } from '@/lib/constants/http';
import { apiPermissionErrorResponse } from '@/lib/api-permission-response';
import { csvZeilen } from '@/lib/export/csv';
import { ExportLadeFehler, ladeExportdaten } from '@/lib/export/laden';
import { EXPORT_TABELLEN, EXPORT_TABELLEN_NAMEN } from '@/lib/export/tabellen';

export async function GET() {
  try {
    const supabase = await createSupabaseServerClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) {
      return NextResponse.json({ error: 'Nicht authentifiziert' }, { status: 401, headers: NO_CACHE_HEADERS });
    }

    // Whole-table export: only for owners/admins of the organisation (not by module rights). Must stay before any
    // data access; a failed role lookup denies as well (503, no export).
    const { requireApiOrgAdmin } = await import('@/lib/api-permissions');
    await requireApiOrgAdmin();

    const { getAccessibleHaeuserIds, getAccessibleWohnungIds } = await import('@/lib/object-scope');
    const haeuserIds = await getAccessibleHaeuserIds();
    const wohnungIds = await getAccessibleWohnungIds();

    // Without access to any house nothing is read, not even tables without a house reference (tasks)
    const daten = haeuserIds !== null && haeuserIds.length === 0
      ? {}
      : await ladeExportdaten(supabase, EXPORT_TABELLEN_NAMEN, { haeuserIds, wohnungIds });

    const csvDaten = Object.fromEntries(
      EXPORT_TABELLEN_NAMEN.map((name) => [name, csvZeilen(daten[name] ?? [], EXPORT_TABELLEN[name].spalten)])
    );

    // Offload ZIP generation to Worker
    const { generateZIP } = await import('@/lib/worker-client');
    const zipResponse = await generateZIP(csvDaten, 'datenexport.zip');

    // Add no-cache headers to the ZIP response
    const headers = new Headers(zipResponse.headers);
    Object.entries(NO_CACHE_HEADERS).forEach(([key, value]) => {
      headers.set(key, value);
    });

    return new NextResponse(zipResponse.body, {
      status: zipResponse.status,
      statusText: zipResponse.statusText,
      headers
    });
  } catch (error) {
    unstable_rethrow(error);
    // 403 PERMISSION_DENIED (no owner/admin) or 503 PERMISSION_CHECK_FAILED (the role lookup itself failed)
    const permissionResponse = apiPermissionErrorResponse(error);
    if (permissionResponse) return permissionResponse;
    if (error instanceof ExportLadeFehler) {
      return NextResponse.json({
        error: `Der Export wurde abgebrochen, weil „${error.label}“ nicht vollständig gelesen werden konnte.`
      }, { status: 500, headers: NO_CACHE_HEADERS });
    }
    console.error('Error during data export process:', error);
    return NextResponse.json({ error: 'Fehler beim Exportieren der Daten.' }, { status: 500, headers: NO_CACHE_HEADERS });
  }
}
