import type { Metadata } from 'next';
import { Suspense } from "react"
import { requireAuthenticatedUser } from '@/lib/server/route-access';
import { privateNoindexMetadata } from '@/lib/seo';
import { getDashboardSummary, getNebenkostenChartData } from "@/lib/data-fetching"
import { PageTopBar } from "@/components/dashboard/shell"
import { DashboardView } from "./dashboard-view"
import { DashboardSkeleton } from "./skeleton"

// Prevent this private dashboard page from being indexed by search engines
export const metadata: Metadata = privateNoindexMetadata;

export default function Dashboard() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <DashboardContent />
    </Suspense>
  )
}

async function DashboardContent() {
  // Ensure authentication first to avoid database errors during pre-fetching
  const { supabase } = await requireAuthenticatedUser();

  // Fetch real data from database
  const [summary, nebenkostenData] = await Promise.all([
    getDashboardSummary(supabase),
    getNebenkostenChartData(supabase)
  ]);

  const { data: nebenkostenChartData, year: nebenkostenYear } = nebenkostenData ?? { data: [], year: new Date().getFullYear() };

  if (!summary) {
    console.warn('[dashboard] Dashboard summary unavailable (both RPC and fallback failed).');
    return (
      <>
        <PageTopBar breadcrumbs={[{ label: "Dashboard" }]} />
        <div role="alert" className="flex flex-col gap-8 p-8 text-center text-muted-foreground">Dashboard-Daten konnten nicht geladen werden.</div>
      </>
    );
  }

  return (
    <DashboardView
      summary={summary}
      nebenkostenData={nebenkostenChartData}
      nebenkostenYear={nebenkostenYear}
    />
  )
}
