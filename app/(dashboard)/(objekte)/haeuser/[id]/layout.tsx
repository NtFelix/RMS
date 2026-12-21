import { Suspense } from "react";
import { HausBuehne, HausBuehneVorschau } from "@/components/houses/gebaeude/buehne";
import { sortiereFuerGebaeude } from "@/components/houses/gebaeude/bauplan";
import { adresse } from "@/components/houses/detail/format";
import { ladeHausDetail } from "@/lib/server/haus-detail";

type Params = Promise<{ id: string }>;

/**
 * Gemeinsames Layout von Haus und Wohnung: das gezeichnete Gebäude bleibt beim Wechsel stehen, nur der Inhalt darunter
 * lädt neu. ladeHausDetail ist je Request gecacht, Layout und Seite teilen sich also eine Abfrage.
 */
export default function HausLayout({ children, params }: { children: React.ReactNode; params: Params }) {
  return (
    <>
      <Suspense fallback={<HausBuehneVorschau />}>
        <Buehne params={params} />
      </Suspense>
      {children}
    </>
  );
}

async function Buehne({ params }: { params: Params }) {
  const { id } = await params;
  const ergebnis = await ladeHausDetail(id);
  // Kein Zugriff, nicht gefunden, Ladefehler: das behandelt die Seite, hier bleibt der Platz leer
  if (ergebnis.status !== "ok") return null;
  const { haus, wohnungen, kennzahlen, rechte } = ergebnis.detail;
  return (
    <HausBuehne
      haus={{
        id: haus.id,
        name: haus.name,
        anschrift: adresse(haus),
        flaeche: kennzahlen.flaeche,
        wohnungen: rechte.wohnungenAnsehen
          ? sortiereFuerGebaeude(wohnungen).map((w) => ({
              id: w.id,
              name: w.name,
              groesse: w.groesse,
              miete: w.miete,
              belegt: w.status === "vermietet",
            }))
          : null,
      }}
    />
  );
}
