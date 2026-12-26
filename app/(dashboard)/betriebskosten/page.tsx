// Remove "use client" from here as this file will be a Server Component

import { fetchHaeuser as fetchHaeuserServer, fetchWithRpcFallback } from "../../../lib/data-fetching";
import { fetchNebenkostenListOptimized } from "@/app/betriebskosten-actions";
import { requireAuthenticatedUser } from "@/lib/server/route-access";
import BetriebskostenClientView from "./client-wrapper"; // Import the default export
import { BETRIEBSKOSTEN_GUIDE_COOKIE } from "@/constants/guide";
import { Suspense } from "react";
import { cookies } from "next/headers";
import { BetriebskostenSkeleton } from "./skeleton";
// Types are still needed for data fetching
import { OptimizedNebenkosten } from "@/types/optimized-betriebskosten";
import { hasPermission } from "@/lib/permissions";
import { redirect } from "next/navigation";
import { istNebenkostenVorauszahlung } from "@/utils/finanz-tags";

// The shell (rail column, top bar) and the skeleton stream first, the data follows: same pattern as /haeuser.
export default function BetriebskostenPage() {
  return (
    <Suspense fallback={<BetriebskostenSkeleton />}>
      <BetriebskostenContent />
    </Suspense>
  );
}

async function BetriebskostenContent() {
  const { supabase, user } = await requireAuthenticatedUser();
  // The "Anleitung" card is hidden by a cookie the server can read: the first render (server and hydration) already
  // knows whether it is shown, instead of showing it on the server and removing it again on the client.
  const showGuide = (await cookies()).get(BETRIEBSKOSTEN_GUIDE_COOKIE)?.value !== 'true';

  // Permission check.
  const [canView, canCreate, canEdit, canDelete, canViewMeters] = await Promise.all([
    hasPermission('betriebskosten', 'ansehen'),
    hasPermission('betriebskosten', 'erstellen'),
    hasPermission('betriebskosten', 'bearbeiten'),
    hasPermission('betriebskosten', 'loeschen'),
    hasPermission('zaehler', 'ansehen'),
  ]);
  if (!canView) {
    redirect('/unauthorized');
  }

  const [
    nebenkostenResult,
    haeuserData,
    tenantsData,
    financesData
  ] = await Promise.all([
    fetchNebenkostenListOptimized(),
    fetchHaeuserServer(supabase),
    fetchWithRpcFallback(
      supabase,
      'get_betriebskosten_mieter_overview',
      {},
      async () => {
        const { data, error } = await supabase.from('Mieter').select('id, wohnung_id, nebenkosten, einzug, auszug');
        if (error) throw error;
        return data;
      },
      'betriebskosten_mieter_overview'
    ),
    fetchWithRpcFallback(
      supabase,
      'get_betriebskosten_finanzen_overview',
      { years_back: 5 },
      async () => {
        const { data, error } = await supabase
          .from('Finanzen')
          .select('id, betrag, ist_einnahmen, tags, datum, wohnung_id')
          .eq('ist_einnahmen', true)
          .gte('datum', `${new Date().getFullYear() - 5}-01-01`)
          .not('tags', 'is', null);
        if (error) throw error;
        return data.filter(finance => istNebenkostenVorauszahlung(finance.tags));
      },
      'betriebskosten_finanzen_overview'
    )
  ]);

  const nebenkostenData: OptimizedNebenkosten[] = nebenkostenResult.success ? nebenkostenResult.data || [] : [];
  const tenants = tenantsData || [];
  const finances = financesData || [];

  let ownerName = "Vermieter Name";
  if (user) {
    const firstName = user.user_metadata?.first_name;
    const lastName = user.user_metadata?.last_name;
    let constructedName = "";
    if (firstName && lastName) constructedName = `${firstName} ${lastName}`;
    else if (firstName) constructedName = firstName;
    else if (lastName) constructedName = lastName;
    ownerName = constructedName || user.email || "Vermieter Name";
  }

  return (
    <BetriebskostenClientView
      initialNebenkosten={nebenkostenData}
      initialHaeuser={haeuserData}
      initialTenants={tenants}
      initialFinances={finances}
      ownerName={ownerName}
      initialShowGuide={showGuide}
      canCreate={canCreate}
      canEdit={canEdit}
      canDelete={canDelete}
      canViewMeters={canViewMeters}
    />
  );
}
