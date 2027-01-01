import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { ladeHausKautionen, ladeHausVertraege, ladeHausZaehler, ladeWohnungFinanzen } from "@/lib/server/haus-bereiche";
import { ladeHausDetail } from "@/lib/server/haus-detail";
import { getTodayISOString } from "@/utils/date-calculations";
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
  const { finanzenAnsehen, kautionenAnsehen, zaehlerAnsehen, mieterAnsehen } = detail.rechte;
  return (
    <WohnungDetail
      detail={detail}
      wohnung={wohnung}
      heute={getTodayISOString()}
      // Nicht awaiten: die Karten streamen nach
      vertraege={mieterAnsehen ? ladeHausVertraege(detail.haus.id, wohnung.id) : null}
      kautionen={kautionenAnsehen ? ladeHausKautionen(detail.haus.id) : null}
      finanzen={finanzenAnsehen ? ladeWohnungFinanzen(detail.haus.id, wohnung.id) : null}
      zaehler={zaehlerAnsehen ? ladeHausZaehler(detail.haus.id, wohnung.id) : null}
    />
  );
}
