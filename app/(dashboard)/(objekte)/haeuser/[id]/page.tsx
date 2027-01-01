import { Suspense } from "react";
import { ladeHausAbrechnungen, ladeHausFinanzverlauf } from "@/lib/server/haus-bereiche";
import { ladeHausDetail } from "@/lib/server/haus-detail";
import { ladeHausVerbrauch } from "@/lib/server/haus-verbrauch";
import { HausUebersicht } from "@/components/houses/detail/haus-uebersicht";
import { hausDetailOderAbbruch } from "./haus-detail-abbruch";
import { HausDetailFehler } from "./haus-detail-status";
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
  // Nicht awaiten: die Karten streamen nach, die Seite wartet auf keine der drei Abfragen
  const { id: hausId } = detail.haus;
  const finanzen = detail.rechte.finanzenAnsehen ? ladeHausFinanzverlauf(hausId) : null;
  const abrechnungen = detail.rechte.betriebskostenAnsehen ? ladeHausAbrechnungen(hausId) : null;
  const verbrauch = detail.rechte.zaehlerAnsehen ? ladeHausVerbrauch(hausId) : null;
  return <HausUebersicht detail={detail} finanzen={finanzen} abrechnungen={abrechnungen} verbrauch={verbrauch} />;
}
