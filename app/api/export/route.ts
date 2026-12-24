import { NextResponse } from 'next/server';
import { unstable_rethrow } from 'next/navigation';
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { NO_CACHE_HEADERS } from '@/lib/constants/http';
import { apiPermissionErrorResponse } from '@/lib/api-permission-response';
import { exportDatei, ExportFormatFehler } from '@/lib/export/datei';
import { ExportLadeFehler, ExportUmfangFehler, ladeExportdaten, leeresErgebnis } from '@/lib/export/laden';
import { EXPORT_FORMATE, exportAnfrageSchema, tabellenZuKategorien } from '@/lib/export/optionen';

export async function POST(request: Request) {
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

    const anfrage = exportAnfrageSchema.safeParse(await request.json().catch(() => null));
    if (!anfrage.success) {
      return NextResponse.json({ error: 'Ungültige Export-Einstellungen.' }, { status: 400, headers: NO_CACHE_HEADERS });
    }
    const { kategorien, format, ...rest } = anfrage.data;
    const { maxZeilen } = EXPORT_FORMATE.find(({ id }) => id === format)!;
    const auswahl = { ...rest, tabellen: tabellenZuKategorien(kategorien), maxZeilen };

    const { getAccessibleHaeuserIds, getAccessibleWohnungIds } = await import('@/lib/object-scope');
    const haeuserIds = await getAccessibleHaeuserIds();
    const wohnungIds = await getAccessibleWohnungIds();

    // Without access to any house nothing is read, not even tables without a house reference (tasks)
    const ergebnisse = haeuserIds !== null && haeuserIds.length === 0
      ? leeresErgebnis(auswahl)
      : await ladeExportdaten(supabase, auswahl, { haeuserIds, wohnungIds });

    const datei = await exportDatei(ergebnisse, anfrage.data);

    // Add no-cache headers to the file response
    const headers = new Headers(datei.headers);
    Object.entries(NO_CACHE_HEADERS).forEach(([key, value]) => {
      headers.set(key, value);
    });

    return new NextResponse(datei.body, {
      status: datei.status,
      statusText: datei.statusText,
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
    if (error instanceof ExportFormatFehler || error instanceof ExportUmfangFehler) {
      return NextResponse.json({ error: error.message }, { status: 422, headers: NO_CACHE_HEADERS });
    }
    console.error('Error during data export process:', error);
    return NextResponse.json({ error: 'Fehler beim Exportieren der Daten.' }, { status: 500, headers: NO_CACHE_HEADERS });
  }
}
