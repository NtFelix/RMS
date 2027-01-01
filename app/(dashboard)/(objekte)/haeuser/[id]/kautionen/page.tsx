import { Suspense } from "react";
import { redirect } from "next/navigation";
import { HausKautionenBereich } from "@/components/houses/detail/haus-kautionen";
import { mieterOhneKaution } from "@/lib/haus-kautionen";
import { ladeHausKautionen } from "@/lib/server/haus-bereiche";
import { ladeHausDetail } from "@/lib/server/haus-detail";
import { hausDetailOderAbbruch } from "../haus-detail-abbruch";
import { HausDetailFehler } from "../haus-detail-status";
import { HausDetailSkeleton } from "../skeleton";

export default function HausKautionenPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<HausDetailSkeleton />}>
      <KautionenInhalt params={params} />
    </Suspense>
  );
}

async function KautionenInhalt({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // Zuerst der Zugriff auf das Haus (Objekt-Umfang), dann der Bereich mit dem Recht seines Moduls
  const detail = hausDetailOderAbbruch(await ladeHausDetail(id));
  if (!detail) return <HausDetailFehler />;
  if (!detail.rechte.kautionenAnsehen) redirect("/unauthorized");
  const ergebnis = await ladeHausKautionen(detail.haus.id);
  return (
    <HausKautionenBereich
      haus={{ id: detail.haus.id, name: detail.haus.name }}
      ergebnis={ergebnis}
      ohne={ergebnis.status === "ok" ? mieterOhneKaution(detail.wohnungen, ergebnis.daten) : []}
      darfErstellen={detail.rechte.kautionenErstellen}
    />
  );
}
