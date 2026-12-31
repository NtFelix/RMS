import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { ladeHausDetail } from "@/lib/server/haus-detail";
import { WohnungDetail } from "@/components/houses/detail/wohnung-detail";
import { hausDetailOderAbbruch } from "../../haus-detail-abbruch";
import { HausDetailFehler } from "../../haus-detail-status";
import { HausDetailSkeleton } from "../../skeleton";

export default function WohnungPage({ params }: { params: Promise<{ id: string; wohnungId: string }> }) {
  return (
    <Suspense fallback={<HausDetailSkeleton />}>
      <WohnungInhalt params={params} />
    </Suspense>
  );
}

async function WohnungInhalt({ params }: { params: Promise<{ id: string; wohnungId: string }> }) {
  const { id, wohnungId } = await params;
  const detail = hausDetailOderAbbruch(await ladeHausDetail(id));
  if (!detail) return <HausDetailFehler />;
  // Wohnungen gehören zum Modul wohnungen: ohne dessen Leserecht keine Wohnungsansicht
  if (!detail.rechte.wohnungenAnsehen) redirect("/unauthorized");
  const wohnung = detail.wohnungen.find((w) => w.id === wohnungId);
  if (!wohnung) notFound();
  return <WohnungDetail detail={detail} wohnung={wohnung} />;
}
