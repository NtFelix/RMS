import { Suspense } from "react";
import { redirect } from "next/navigation";
import { ladeHausVertraege } from "@/lib/server/haus-bereiche";
import { ladeHausDetail } from "@/lib/server/haus-detail";
import type { VertragsStaende } from "@/lib/mietvertrag";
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

/** Nur Beginn und Stand je Vertrag; null, wenn das Laden scheitert, dann fehlt die Angabe in der Zeile. */
async function vertragsStaende(hausId: string): Promise<VertragsStaende | null> {
  const ergebnis = await ladeHausVertraege(hausId);
  if (ergebnis.status !== "ok") return null;
  return Object.fromEntries(Object.entries(ergebnis.daten).map(([id, { beginn, stand }]) => [id, { beginn, stand }]));
}

async function WohnungenInhalt({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const detail = hausDetailOderAbbruch(await ladeHausDetail(id));
  if (!detail) return <HausDetailFehler />;
  if (!detail.rechte.wohnungenAnsehen) redirect("/unauthorized");
  // Nicht awaiten: der Vertragsstand streamt in die Zeilen nach
  return <HausWohnungenBereich detail={detail} vertraege={detail.rechte.mieterAnsehen ? vertragsStaende(detail.haus.id) : null} />;
}
