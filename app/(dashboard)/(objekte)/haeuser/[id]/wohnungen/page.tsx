import { Suspense } from "react";
import { redirect } from "next/navigation";
import { ladeHausDetail } from "@/lib/server/haus-detail";
import { HausWohnungenBereich } from "@/components/houses/detail/haus-wohnungen";
import { hausDetailOderAbbruch } from "../haus-detail-abbruch";
import { HausDetailFehler } from "../haus-detail-status";
import { HausDetailSkeleton } from "../skeleton";

export default function HausWohnungenPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<HausDetailSkeleton />}>
      <WohnungenInhalt params={params} />
    </Suspense>
  );
}

async function WohnungenInhalt({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const detail = hausDetailOderAbbruch(await ladeHausDetail(id));
  if (!detail) return <HausDetailFehler />;
  if (!detail.rechte.wohnungenAnsehen) redirect("/unauthorized");
  return <HausWohnungenBereich detail={detail} />;
}
