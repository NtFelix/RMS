// "use client" directive removed - this is now a Server Component file.

import { requireAuthenticatedUser } from "@/lib/server/route-access";
import { fetchWithRpcFallback } from "@/lib/data-fetching";
import { handleSubmit as mieterServerAction } from "../../../app/mieter-actions";
import MieterClientView from "./client-wrapper"; // Import the default export
import { hasPermission } from "@/lib/permissions";
import { canViewKautionen as ladeCanViewKautionen } from "@/lib/server/kautionen-recht";
import { redirect } from "next/navigation";

import type { Tenant } from "@/types/Tenant";
import { MIETER_PERSON_EMBED, mitPersonenfeldern } from "@/lib/personen";
import type { Wohnung } from "@/types/Wohnung";
import { getTodayISOString, isTenantActive } from "@/utils/date-calculations";

import { Suspense } from "react";
import { MieterSkeleton } from "./skeleton";

export default function MieterPage() {
  return (
    <Suspense fallback={<MieterSkeleton />}>
      <MieterContent />
    </Suspense>
  );
}

async function MieterContent() {
  const { supabase } = await requireAuthenticatedUser();

  // Permission check.
  // `canViewKautionen` (Modul `kautionen`, GH-6) steuert nur, was die Seite anzeigt (Kautionskarte, Menüeinträge);
  // maßgeblich bleiben die RPCs und die Datenbank.
  const [canView, canCreate, canEdit, canDelete, canViewKautionen, accessibleIdsResult] = await Promise.all([
    hasPermission('mieter', 'ansehen'),
    hasPermission('mieter', 'erstellen'),
    hasPermission('mieter', 'bearbeiten'),
    hasPermission('mieter', 'loeschen'),
    ladeCanViewKautionen(),
    supabase.rpc('get_accessible_haeuser_ids'),
  ]);
  // Fail-closed wie getAccessibleHaeuserIds (lib/object-scope): ohne bekannten Objekt-Umfang kein Haus statt aller Häuser der Organisation
  if (accessibleIdsResult.error) console.error('get_accessible_haeuser_ids fehlgeschlagen:', accessibleIdsResult.error);
  const accessibleIds = accessibleIdsResult.error ? [] : accessibleIdsResult.data;
  if (!canView) {
    redirect('/unauthorized');
  }

  // Wohnungen im Objekt-Umfang (null = uneingeschränkt), einmal für Fallback-Abfrage und Nachfilter. Ein Fehler zählt
  // als "keine Wohnung", damit nie ungefiltert geladen wird.
  const ladeWohnungIdsImUmfang = async (): Promise<string[] | null> => {
    if (accessibleIds === null) return null;
    const { data, error } = await supabase.from('Wohnungen').select('id').in('haus_id', accessibleIds);
    if (error) console.error('Wohnungen im Objekt-Umfang konnten nicht geladen werden:', error);
    return data?.map(w => w.id) ?? [];
  };
  const wohnungIdsPromise = ladeWohnungIdsImUmfang();

  // Load data in parallel to eliminate waterfalls
  const [
    rawWohnungen,
    rawMieter,
    wohnungIds
  ] = await Promise.all([
    fetchWithRpcFallback(
      supabase,
      'get_mieter_wohnungen_overview',
      {},
      async () => {
        let q = supabase.from('Wohnungen').select('id,name,groesse,miete,haus_id,Haeuser(name)');
        // Leere Liste heißt "kein Haus" und muss filtern; nur null ist uneingeschränkt.
        if (accessibleIds !== null) {
          q = q.in('haus_id', accessibleIds);
        }
        const { data, error } = await q;
        if (error) {
          console.error('Fehler beim Laden der Wohnungen:', error);
          throw error;
        }
        return data;
      },
      'mieter_wohnungen_overview'
    ),
    fetchWithRpcFallback(
      supabase,
      'get_mieter_details_overview',
      {},
      async () => {
        // Fallback-Select bewusst OHNE das Altfeld `kaution`: Sonst würde ein RPC-Fehler das Modulrecht `kautionen`
        // umgehen und eingefrorene Altwerte anzeigen (GH-6). Name, E-Mail und Telefon kommen aus der eingebetteten
        // Person (GH-30); Bewerber werden hier nicht geladen (eigene Tabelle "Bewerber").
        let q = supabase.from('Mieter').select(`id,wohnung_id,person_id,einzug,auszug,nebenkosten,notiz,${MIETER_PERSON_EMBED}`);
        const erlaubt = await wohnungIdsPromise;
        if (erlaubt !== null) {
          q = q.in('wohnung_id', erlaubt);
        }
        const { data, error } = await q;
        if (error) {
          console.error('Fehler beim Laden der Mieter:', error);
          throw error;
        }
        return data;
      },
      'mieter_details_overview'
    ),
    wohnungIdsPromise
  ]);

  // Name, E-Mail und Telefon: Der RPC liefert sie bereits als Felder; die Fallback-Abfrage liefert die eingebettete
  // Person (Schlüssel `person`), daraus werden sie hier abgeleitet (GH-30). Jede Zeile ist ein Mieter: Die Altspalte
  // status (bis Migration M2 noch vorhanden) wird bewusst nicht übernommen.
  const mieterMitFeldern: Tenant[] = (rawMieter || []).map((m: any) => ({
    ...(m.person !== undefined ? mitPersonenfeldern(m) : m),
    status: 'mieter',
  }));

  // Post-fetch application-level filtering to guarantee scoping
  let filteredMieter: any[] = mieterMitFeldern;
  let filteredWohnungen = rawWohnungen || [];

  if (wohnungIds !== null) {
    const ids = new Set(wohnungIds);
    filteredMieter = mieterMitFeldern.filter((m: any) => !m.wohnung_id || ids.has(m.wohnung_id));
    filteredWohnungen = (rawWohnungen || []).filter((w: any) => ids.has(w.id));
  }

  const todayStr = getTodayISOString();

  const wohnungen: Wohnung[] = filteredWohnungen.map((apt: any) => {
    // If the data comes from our enriched RPC, it already has status and tenant
    if (apt.status && apt.tenant != null) {
      return {
        ...apt,
        Haeuser: Array.isArray(apt.Haeuser) ? apt.Haeuser[0] : apt.Haeuser,
      } as Wohnung;
    }

    // Fallback mapping logic
    const tenant = filteredMieter.find((t: any) => t.wohnung_id === apt.id);
    let status: 'frei' | 'vermietet' = 'frei';
    if (tenant && isTenantActive(tenant.auszug, todayStr)) {
      status = 'vermietet';
    }
    return {
      ...apt,
      Haeuser: Array.isArray(apt.Haeuser) ? apt.Haeuser[0] : apt.Haeuser,
      status,
      tenant: tenant ? { id: tenant.id, name: tenant.name, einzug: tenant.einzug as string, auszug: tenant.auszug as string } : undefined,
    } as Wohnung;
  });

  // Die RPC liefert `kaution` nur mit Modulrecht (sonst NULL); ohne Recht wird es hier zusätzlich entfernt.
  const mieter: Tenant[] = filteredMieter.map(m => (canViewKautionen ? { ...m } : { ...m, kaution: null }));



  return (
    <MieterClientView
      initialTenants={mieter}
      initialWohnungen={wohnungen}
      serverAction={mieterServerAction}
      canCreate={canCreate}
      canEdit={canEdit}
      canDelete={canDelete}
      canViewKautionen={canViewKautionen}
    />
  );
}
