import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { MietvertragDetail } from "@/components/houses/detail/mietvertrag-detail";
import { ladeHausKautionen, ladeHausVertraege } from "@/lib/server/haus-bereiche";
import { ladeHausDetail } from "@/lib/server/haus-detail";
import { getTodayISOString } from "@/utils/date-calculations";
import { hausDetailOderAbbruch } from "../../../../haus-detail-abbruch";
import { HausDetailFehler } from "../../../../haus-detail-status";
import { HausDetailSkeleton } from "../../../../skeleton";

type Params = Promise<{ id: string; wohnungId: string; vertragId: string }>;

export default function MietvertragPage({ params }: { params: Params }) {
  return (
    <Suspense fallback={<HausDetailSkeleton />}>
      <VertragInhalt params={params} />
    </Suspense>
  );
}

async function VertragInhalt({ params }: { params: Params }) {
  const { id, wohnungId, vertragId } = await params;
  const detail = hausDetailOderAbbruch(await ladeHausDetail(id));
  if (!detail) return <HausDetailFehler />;
  if (!detail.rechte.wohnungenAnsehen) redirect("/unauthorized");
  const wohnung = detail.wohnungen.find((w) => w.id === wohnungId);
  if (!wohnung) notFound();

  // Nicht awaiten: die Kaution streamt nach
  const kautionen = detail.rechte.kautionenAnsehen ? ladeHausKautionen(detail.haus.id) : null;
  const vertraege = await ladeHausVertraege(detail.haus.id, wohnung.id);
  if (vertraege.status === "keinZugriff") redirect("/unauthorized");
  if (vertraege.status === "fehler") return <HausDetailFehler />;
  const alle = Object.values(vertraege.daten);
  const vertrag = alle.find((v) => v.id === vertragId);
  if (!vertrag) notFound();

  return (
    <MietvertragDetail
      // Nach einem Wechsel zwischen Verträgen beginnen die Dialoge und das Dokument von vorn
      key={vertrag.id}
      haus={{ id: detail.haus.id, name: detail.haus.name }}
      wohnung={wohnung}
      vertrag={vertrag}
      fruehere={alle.filter((v) => v.id !== vertrag.id && v.stand.art === "beendet").sort((a, b) => b.beginn.localeCompare(a.beginn))}
      heute={getTodayISOString()}
      darfBearbeiten={detail.rechte.mieterBearbeiten}
      kautionen={kautionen}
      darfKautionAnlegen={detail.rechte.kautionenErstellen}
    />
  );
}
