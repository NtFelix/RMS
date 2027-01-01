import { Suspense } from "react";
import { redirect } from "next/navigation";
import { ladeHausFinanzen } from "@/lib/server/haus-bereiche";
import { ladeHausDetail } from "@/lib/server/haus-detail";
import { HausFinanzenBereich } from "@/components/houses/detail/haus-finanzen";
import { hausDetailOderAbbruch } from "../haus-detail-abbruch";
import { HausDetailFehler } from "../haus-detail-status";
import { HausDetailSkeleton } from "../skeleton";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ wohnung?: string | string[] }> };

export default function HausFinanzenPage(props: Props) {
  return (
    <Suspense fallback={<HausDetailSkeleton />}>
      <FinanzenInhalt {...props} />
    </Suspense>
  );
}

async function FinanzenInhalt({ params, searchParams }: Props) {
  const [{ id }, { wohnung: wohnungId }] = await Promise.all([params, searchParams]);
  // Zuerst der Zugriff auf das Haus (Objekt-Umfang), dann der Bereich mit dem Recht seines Moduls
  const detail = hausDetailOderAbbruch(await ladeHausDetail(id));
  if (!detail) return <HausDetailFehler />;
  const haus = { id: detail.haus.id, name: detail.haus.name };
  // Nur Wohnungen dieses Hauses filtern; eine fremde ID zeigt das ganze Haus
  const gefiltert = detail.wohnungen.find((w) => w.id === wohnungId);
  const wohnung = gefiltert && { id: gefiltert.id, name: gefiltert.name };
  const ergebnis = await ladeHausFinanzen(haus.id, wohnung?.id);
  if (ergebnis.status === "keinZugriff") redirect("/unauthorized");
  return <HausFinanzenBereich haus={haus} wohnung={wohnung} ergebnis={ergebnis} />;
}
