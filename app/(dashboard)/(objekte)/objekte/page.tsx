import { Suspense } from "react";
import { redirect } from "next/navigation";
import { berechneAuswertung } from "@/lib/objekte-auswertung";
import { ladeHaeuserListe } from "@/lib/server/haeuser-liste";
import { ladeObjekteBestand } from "@/lib/server/objekte-bestand";
import { ObjekteClientView } from "./client-wrapper";
import { ObjekteLaden } from "./laden";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

/** Startseite der Objekte mit zwei Tabs: Karte der Häuser und Übersicht über Häuser und Wohnungen (?tab=overview). */
export default function ObjektePage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<ObjekteLaden />}>
      <ObjekteContent searchParams={searchParams} />
    </Suspense>
  );
}

/**
 * Die Karte braucht haeuser:ansehen, der Übersicht genügt eines der beiden Leserechte. Der Proxy lässt die Seite deshalb
 * ohne Modulprüfung durch, geprüft wird hier.
 */
async function ObjekteContent({ searchParams }: { searchParams: SearchParams }) {
  const [liste, bestand, { tab }] = await Promise.all([ladeHaeuserListe(), ladeObjekteBestand(), searchParams]);
  if (bestand.status === "keinRecht") redirect("/unauthorized");
  if (liste.status === "keinRecht" && tab !== "overview") redirect("/wohnungen");

  return (
    <ObjekteClientView
      haeuser={liste}
      auswertung={bestand.status === "ok" ? berechneAuswertung(bestand.haeuser, bestand.wohnungen, bestand.rechte) : null}
    />
  );
}
