// "use client" directive removed. This file is now a pure Server Component.

import { requireAuthenticatedUser } from "@/lib/server/route-access";
import HaeuserClientView from "./client-wrapper"; // Import the default export client view
import { formatNumber } from "@/utils/format";
import { House } from "@/components/tables/house-table"; // Type for enrichedHaeuser
import { hasPermission } from "@/lib/permissions";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { pickCurrentTenantPerApartment } from "@/lib/tenant-access";
import { isTenantActive } from "@/utils/date-calculations";
import { HAEUSER_ANSICHT_COOKIE, alsHaeuserAnsicht } from "@/components/houses/ansicht";
import { sortiereFuerGebaeude } from "@/components/houses/gebaeude/bauplan";

import { Suspense } from "react";
import { HaeuserLaden } from "./laden";

export default function HaeuserPage() {
  return (
    <Suspense fallback={<HaeuserLaden />}>
      <HaeuserContent />
    </Suspense>
  );
}

async function HaeuserContent() {
  const { supabase } = await requireAuthenticatedUser();

  const [canView, canCreate, canEdit, canDelete, accessibleIdsResult] = await Promise.all([
    hasPermission('haeuser', 'ansehen'),
    hasPermission('haeuser', 'erstellen'),
    hasPermission('haeuser', 'bearbeiten'),
    hasPermission('haeuser', 'loeschen'),
    supabase.rpc('get_accessible_haeuser_ids'),
  ]);
  // Fail-closed wie lib/object-scope: ohne bekannten Objekt-Umfang kein Haus statt aller Häuser der Organisation
  if (accessibleIdsResult.error) console.error('get_accessible_haeuser_ids fehlgeschlagen:', accessibleIdsResult.error);
  const accessibleIds = accessibleIdsResult.error ? [] : accessibleIdsResult.data;
  if (!canView) {
    redirect('/unauthorized');
  }

  // Load data in parallel with object-scope filtering.
  // Direct queries are used instead of RPCs because the overview RPCs
  // (get_haeuser_overview etc.) do not apply get_accessible_haeuser_ids().
  // Using direct queries with scope filtering ensures restricted employees
  // only see data they have object-level access to.
  const fetchScopedHouses = async () => {
    try {
      let q = supabase.from('Haeuser').select('*');
      if (accessibleIds !== null) q = q.in('id', accessibleIds);
      const { data, error } = await q;
      if (error) throw error;
      return data;
    } catch (e) {
      console.error('Error fetching Haeuser with scope:', e);
      return null;
    }
  };

  const fetchScopedApartments = async () => {
    try {
      let q = supabase.from('Wohnungen').select('*');
      if (accessibleIds !== null) q = q.in('haus_id', accessibleIds);
      const { data, error } = await q;
      if (error) throw error;
      return data;
    } catch (e) {
      console.error('Error fetching Wohnungen with scope:', e);
      return null;
    }
  };

  const fetchScopedTenants = async () => {
    try {
      const { data, error } = await supabase.from('Mieter').select('wohnung_id,einzug,auszug');
      if (error) throw error;
      return data;
    } catch (e) {
      console.error('Error fetching Mieter:', e);
      return null;
    }
  };

  const [
    housesData,
    apartmentsData,
    tenantsData
  ] = await Promise.all([
    fetchScopedHouses(),
    fetchScopedApartments(),
    fetchScopedTenants(),
  ]);

  // Ohne Wohnungen oder Mieter wären Belegung und Miete jedes Hauses falsch: lieber ein Fehler als falsche Zahlen
  if (housesData === null || apartmentsData === null || tenantsData === null) {
    return <div role="alert" className="p-8 text-center text-muted-foreground">Fehler beim Laden der Häuser. Bitte versuchen Sie es später erneut.</div>;
  }

  const houses = housesData;
  const apartments = apartmentsData;
  const tenants = tenantsData;

  // Get today's date in YYYY-MM-DD format in local time
  const now = new Date()
  const todayStr = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0')
  ].join('-')

  const currentTenants = pickCurrentTenantPerApartment(tenants, todayStr);

  // Enrich houses with stats
  const enrichedHaeuser: House[] = houses.map(house => {
    const apts = apartments.filter(a => a.haus_id === house.id);
    const totalApartments = apts.length;
    // Der aktuelle Mieter je Wohnung (nicht die erste Zeile: ausgezogene Mieter können zuerst kommen), wie auf /wohnungen
    const sortiert = sortiereFuerGebaeude(apts);
    const belegung = sortiert.map((apt) => {
      const tenant = currentTenants.get(apt.id);
      return !!tenant && isTenantActive(tenant.auszug, todayStr);
    });
    const freeApartments = belegung.filter((belegt) => !belegt).length;
    const leerstand = sortiert.reduce((sum, apt, i) => (belegung[i] ? sum : sum + Number(apt.miete)), 0);

    let displaySize;
    if (typeof house.groesse === 'number') {
      displaySize = house.groesse.toString();
    } else {
      const calculatedSize = apts.reduce((sum, apt) => sum + Number(apt.groesse), 0);
      displaySize = calculatedSize.toString();
    }

    const totalRent = apts.reduce((sum, apt) => sum + Number(apt.miete), 0);
    const sumOfApartmentSizes = apts.reduce((sum, apt) => sum + Number(apt.groesse), 0);
    const avgRentPerSqm = sumOfApartmentSizes > 0
      ? totalRent / sumOfApartmentSizes
      : 0;

    return {
      ...house,
      totalApartments,
      freeApartments,
      belegung,
      size: displaySize,
      rent: formatNumber(totalRent),
      pricePerSqm: formatNumber(avgRentPerSqm),
      mieten: { soll: totalRent, proQm: avgRentPerSqm, leerstand },
    };
  });

  const startAnsicht = alsHaeuserAnsicht((await cookies()).get(HAEUSER_ANSICHT_COOKIE)?.value) ?? undefined;

  return <HaeuserClientView enrichedHaeuser={enrichedHaeuser} startAnsicht={startAnsicht} canCreate={canCreate} canEdit={canEdit} canDelete={canDelete} />;
}
