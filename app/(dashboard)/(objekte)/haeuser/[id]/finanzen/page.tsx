import { Suspense } from "react";
import { redirect } from "next/navigation";
import { ladeHausFinanzen } from "@/lib/server/haus-bereiche";
import { ladeHausDetail } from "@/lib/server/haus-detail";
import { HausFinanzenBereich } from "@/components/houses/detail/haus-finanzen";
import { hausDetailOderAbbruch } from "../haus-detail-abbruch";
import { HausDetailFehler } from "../haus-detail-status";
import { HausDetailSkeleton } from "../skeleton";

export default function HausFinanzenPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<HausDetailSkeleton />}>
      <FinanzenInhalt params={params} />
    </Suspense>
  );
}

async function FinanzenInhalt({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // Zuerst der Zugriff auf das Haus (Objekt-Umfang), dann der Bereich mit dem Recht seines Moduls
  const detail = hausDetailOderAbbruch(await ladeHausDetail(id));
  if (!detail) return <HausDetailFehler />;
  const haus = { id: detail.haus.id, name: detail.haus.name };
  const ergebnis = await ladeHausFinanzen(haus.id);
  if (ergebnis.status === "keinZugriff") redirect("/unauthorized");
  return <HausFinanzenBereich haus={haus} ergebnis={ergebnis} />;
}
