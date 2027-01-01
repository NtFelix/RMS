import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { getKautionDetailsAction } from "@/app/kautionen-actions";
import { KautionSeite } from "@/components/houses/detail/kaution-seite";
import { ladeHausKautionen } from "@/lib/server/haus-bereiche";
import { ladeHausDetail } from "@/lib/server/haus-detail";
import { getTodayISOString } from "@/utils/date-calculations";
import { hausDetailOderAbbruch } from "../../haus-detail-abbruch";
import { HausDetailFehler } from "../../haus-detail-status";
import { HausDetailSkeleton } from "../../skeleton";

type Params = Promise<{ id: string; kautionId: string }>;

export default function KautionPage({ params }: { params: Params }) {
  return (
    <Suspense fallback={<HausDetailSkeleton />}>
      <KautionInhalt params={params} />
    </Suspense>
  );
}

async function KautionInhalt({ params }: { params: Params }) {
  const { id, kautionId } = await params;
  const detail = hausDetailOderAbbruch(await ladeHausDetail(id));
  if (!detail) return <HausDetailFehler />;
  if (!detail.rechte.kautionenAnsehen) redirect("/unauthorized");

  // Über die Liste des Hauses: eine Kaution aus einem anderen Haus gibt es unter dieser Adresse nicht
  const liste = await ladeHausKautionen(detail.haus.id);
  if (liste.status === "keinZugriff") redirect("/unauthorized");
  if (liste.status === "fehler") return <HausDetailFehler />;
  const eintrag = liste.daten.find((k) => k.kautionId === kautionId);
  if (!eintrag) notFound();

  const ergebnis = await getKautionDetailsAction(eintrag.mieterId, eintrag.kautionId);
  if (!ergebnis.success || !ergebnis.data?.details) return <HausDetailFehler />;
  return (
    <KautionSeite
      key={eintrag.kautionId}
      haus={{ id: detail.haus.id, name: detail.haus.name }}
      eintrag={eintrag}
      details={ergebnis.data.details}
      rechte={ergebnis.data.rechte}
      heute={getTodayISOString()}
    />
  );
}
