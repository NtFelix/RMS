import { Suspense } from "react";
import { ladeHausDetail } from "@/lib/server/haus-detail";
import { HausUebersicht } from "@/components/houses/detail/haus-uebersicht";
import { HausDetailFehler, hausDetailOderAbbruch } from "./haus-detail-status";
import { HausDetailSkeleton } from "./skeleton";

export default function HausPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<HausDetailSkeleton />}>
      <HausInhalt params={params} />
    </Suspense>
  );
}

async function HausInhalt({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const detail = hausDetailOderAbbruch(await ladeHausDetail(id));
  if (!detail) return <HausDetailFehler />;
  return <HausUebersicht detail={detail} />;
}
