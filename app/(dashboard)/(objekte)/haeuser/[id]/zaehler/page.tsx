import { Suspense } from "react";
import { redirect } from "next/navigation";
import { ladeHausZaehler } from "@/lib/server/haus-bereiche";
import { ladeHausDetail } from "@/lib/server/haus-detail";
import { ladeHausVerbrauch } from "@/lib/server/haus-verbrauch";
import { HausZaehlerBereich } from "@/components/houses/detail/haus-zaehler";
import { hausDetailOderAbbruch } from "../haus-detail-abbruch";
import { HausDetailFehler } from "../haus-detail-status";
import { HausDetailSkeleton } from "../skeleton";

export default function HausZaehlerPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<HausDetailSkeleton />}>
      <ZaehlerInhalt params={params} />
    </Suspense>
  );
}

async function ZaehlerInhalt({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // Zuerst der Zugriff auf das Haus (Objekt-Umfang), dann der Bereich mit dem Recht seines Moduls
  const detail = hausDetailOderAbbruch(await ladeHausDetail(id));
  if (!detail) return <HausDetailFehler />;
  const haus = { id: detail.haus.id, name: detail.haus.name };
  // Nicht awaiten: die Verbrauchskarte streamt nach (und prüft zaehler:ansehen selbst)
  const verbrauch = ladeHausVerbrauch(haus.id);
  const ergebnis = await ladeHausZaehler(haus.id);
  if (ergebnis.status === "keinZugriff") redirect("/unauthorized");
  return <HausZaehlerBereich haus={haus} ergebnis={ergebnis} verbrauch={verbrauch} />;
}
