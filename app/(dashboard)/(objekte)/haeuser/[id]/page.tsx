import { Suspense } from "react";
import { ladeHausDetail } from "@/lib/server/haus-detail";
import { ladeHausEinnahmen } from "@/lib/server/haus-einnahmen";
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
  // Nicht awaiten: die Karten streamen nach, die Seite wartet weder auf Buchungen noch auf Ablesungen
  const einnahmen = detail.rechte.finanzenAnsehen ? ladeHausEinnahmen(detail.haus.id) : null;
  const verbrauch = detail.rechte.zaehlerAnsehen ? ladeHausVerbrauch(detail.haus.id) : null;
  return <HausUebersicht detail={detail} einnahmen={einnahmen} verbrauch={verbrauch} />;
}
