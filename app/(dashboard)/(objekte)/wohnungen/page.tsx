// "use client" directive removed from the top of this file.
// This file now exports a Server Component by default.

import { requireAuthenticatedUser } from "@/lib/server/route-access";
import { getApartmentLimitState } from '@/lib/server/apartment-limit';
import WohnungenClientView from './client'; // Import the default export from client.tsx
import type { Wohnung } from "@/types/Wohnung";
import { getTodayISOString, isTenantActive } from "@/utils/date-calculations";
import { pickCurrentTenantPerApartment } from "@/lib/tenant-access";
import { MIETER_PERSON_EMBED, mitPersonenfeldern, type Person } from "@/lib/personen";
import { hasPermission } from "@/lib/permissions";
import { checkTenantViewAccess } from "@/lib/tenant-view-access";
import { redirect } from "next/navigation";

import { Suspense } from "react";
import { WohnungenSkeleton } from "./skeleton";

// Server Component: Fetches data and passes it to the Client Component
export default function WohnungenPage() {
  return (
    <Suspense fallback={<WohnungenSkeleton />}>
      <WohnungenContent />
    </Suspense>
  );
}

async function WohnungenContent() {
  const { supabase } = await requireAuthenticatedUser();

  // Permission check.
  // `mieter:ansehen` runs in the same round as the others: it only decides whether tenant data is delivered with the
  // apartments, never whether the page loads (checkTenantViewAccess, not hasPermission, so that a failed check is
  // repeated once and not mistaken for a missing right).
  const [canView, canCreate, canEdit, canDelete, canViewMeters, tenantAccess, accessibleIdsResult] = await Promise.all([
    hasPermission('wohnungen', 'ansehen'),
    hasPermission('wohnungen', 'erstellen'),
    hasPermission('wohnungen', 'bearbeiten'),
    hasPermission('wohnungen', 'loeschen'),
    hasPermission('zaehler', 'ansehen'),
    checkTenantViewAccess(),
    supabase.rpc('get_accessible_haeuser_ids'),
  ]);
  // Fail-closed wie lib/object-scope: ohne bekannten Objekt-Umfang kein Haus statt aller Häuser der Organisation
  if (accessibleIdsResult.error) console.error('get_accessible_haeuser_ids fehlgeschlagen:', accessibleIdsResult.error);
  const accessibleIds = accessibleIdsResult.error ? [] : accessibleIdsResult.data;
  if (!canView) {
    redirect('/unauthorized');
  }
  // Failed twice: the page still loads and the tenants stay withheld as for a missing right (fail-closed). Nothing on
  // this page shows tenants, so there is nothing to flag or to reload.
  const canViewTenants = tenantAccess.canViewTenants;

  let apartmentCount = 0;

  // Load profile and main data in parallel with object-scope filtering.
  // The accessibleIds check restricts all queries to only houses/apartments
  // the restricted employee has object-level access to.
  const fetchScopedApartmentsCount = async () => {
    let q = supabase.from('Wohnungen').select('*', { count: 'exact', head: true });
    if (accessibleIds !== null) q = q.in('haus_id', accessibleIds);
    return q;
  };
  const fetchScopedApartments = async () => {
    let q = supabase.from('Wohnungen').select('id,name,groesse,miete,haus_id,Haeuser(name)');
    if (accessibleIds !== null) q = q.in('haus_id', accessibleIds);
    return q;
  };
  const fetchScopedHaeuser = async () => {
    let q = supabase.from('Haeuser').select('id,name');
    if (accessibleIds !== null) q = q.in('id', accessibleIds);
    return q;
  };

  const [
    limitState,
    countResult,
    rawApartmentsResult,
    tenantsResult,
    housesResult
  ] = await Promise.all([
    getApartmentLimitState(),
    fetchScopedApartmentsCount(),
    fetchScopedApartments(),
    // Tenants query is unscoped — tenantMap is only accessed by scoped apartment IDs,
    // so extra tenant data is harmless.
    // Without mieter:ansehen only the dates for the status are read: no name and no id is loaded at all.
    // (two selects: the typed client cannot parse a column list that is chosen at runtime)
    canViewTenants
      ? supabase.from('Mieter').select(`id,wohnung_id,einzug,auszug,${MIETER_PERSON_EMBED}`)
      : supabase.from('Mieter').select('wohnung_id,einzug,auszug'),
    fetchScopedHaeuser(),
  ]);

  // Handle count result
  if (countResult.error) console.error('Error fetching apartment count:', countResult.error.message);
  else apartmentCount = countResult.count || 0;

  // Handle data results
  const { data: rawApartments, error: apartmentsError } = rawApartmentsResult;
  if (apartmentsError) console.error('Fehler beim Laden der Wohnungen:', apartmentsError);

  const { data: tenantRows, error: tenantsError } = tenantsResult;
  // Widened: `id` and the person are only there with mieter:ansehen (see the two selects above)
  const tenants = tenantRows ? (tenantRows as Array<{
    wohnung_id: string | null;
    einzug: string | null;
    auszug: string | null;
    id?: string;
    person?: Person | Person[] | null;
  }>).map(mitPersonenfeldern) : null;
  if (tenantsError) console.error('Fehler beim Laden der Mieter:', tenantsError);

  const { data: housesData, error: housesError } = housesResult;
  if (housesError) console.error('Fehler beim Laden der Häuser:', housesError);
  const houses = housesData || [];

  const todayStr = getTodayISOString();

  // The current tenant per apartment (not just the first row: moved-out tenants may come first)
  const tenantMap = pickCurrentTenantPerApartment(tenants ?? [], todayStr);

  const initialWohnungen: Wohnung[] = rawApartments ? rawApartments.map((apt) => {
    const tenant = tenantMap.get(apt.id);
    let status: 'frei' | 'vermietet' = 'frei';
    if (tenant && isTenantActive(tenant.auszug, todayStr)) {
      status = 'vermietet';
    }
    if (!canViewTenants) {
      // Status stays; `tenant` is absent and `tenantAccess: false` marks "no access" (not "no tenant")
      return {
        ...apt,
        Haeuser: Array.isArray(apt.Haeuser) ? apt.Haeuser[0] : apt.Haeuser,
        status,
        tenantAccess: false,
      } as Wohnung;
    }
    return {
      ...apt,
      Haeuser: Array.isArray(apt.Haeuser) ? apt.Haeuser[0] : apt.Haeuser,
      status,
      tenant: tenant ? { id: tenant.id as string, name: tenant.name as string, einzug: tenant.einzug as string, auszug: tenant.auszug as string } : undefined,
    } as Wohnung; // Ensure the mapped object conforms to Wohnung type
  }) : [];

  return (
    <WohnungenClientView
      initialWohnungenData={initialWohnungen}
      housesData={houses}
      serverApartmentCount={apartmentCount}
      serverApartmentLimit={limitState.apartmentLimit}
      serverUserIsEligibleToAdd={limitState.userIsEligibleToAdd}
      serverLimitReason={limitState.limitReason}
      canCreate={canCreate}
      canEdit={canEdit}
      canDelete={canDelete}
      canViewMeters={canViewMeters}
    />
  );
}
