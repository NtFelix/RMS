import { Suspense } from "react";
import { redirect } from "next/navigation";
import { AuswertungAnsicht } from "@/components/objekte/auswertung/auswertung";
import { hasPermission } from "@/lib/permissions";
import { berechneAuswertung } from "@/lib/objekte-auswertung";
import { ladeObjekteBestand } from "@/lib/server/objekte-bestand";
import { AuswertungLeiste } from "./leiste";
import { AuswertungSkeleton } from "./skeleton";

export default function AuswertungPage() {
  return (
    <Suspense fallback={<AuswertungSkeleton />}>
      <AuswertungContent />
    </Suspense>
  );
}

/**
 * Gemeinsame Auswertung für Häuser und Wohnungen. Eine eigene Route, weil sie schon mit einem der beiden Leserechte
 * erreichbar ist; der Proxy lässt sie deshalb ohne Modulprüfung durch, geprüft wird hier.
 */
async function AuswertungContent() {
  const [bestand, darfAnlegen] = await Promise.all([ladeObjekteBestand(), hasPermission("haeuser", "erstellen")]);
  if (bestand.status === "keinRecht") redirect("/unauthorized");
  if (bestand.status === "fehler") {
    return (
      <div role="alert" className="p-8 text-center text-muted-foreground">
        Fehler beim Laden der Auswertung. Bitte versuchen Sie es später erneut.
      </div>
    );
  }

  return (
    <>
      {bestand.rechte.haeuserAnsehen && <AuswertungLeiste darfAnlegen={darfAnlegen} />}
      <AuswertungAnsicht auswertung={berechneAuswertung(bestand.haeuser, bestand.wohnungen, bestand.rechte)} />
    </>
  );
}
