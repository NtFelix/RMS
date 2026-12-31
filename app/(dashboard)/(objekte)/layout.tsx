import { ladeObjekteUebersicht } from "@/lib/server/objekte-uebersicht";
import { ObjekteRahmenProvider } from "@/components/objekte/objekte-rahmen";
import { ObjekteAnsichtPille } from "@/components/objekte/objekte-ansicht-pille";
import { ObjekteRail } from "@/components/objekte/objekte-rail";
import { ObjekteTopBar } from "@/components/objekte/objekte-top-bar";

/**
 * Gemeinsamer Rahmen von /haeuser (inkl. Haus und Wohnung) und /wohnungen: Rail und Top-Bar mit Breadcrumb gehören
 * zum Layout und bleiben beim Seitenwechsel stehen, nur der Inhalt darunter lädt neu. Die Kennzahlen werden nicht
 * abgewartet: der Rahmen rendert sofort (statischer Teil), die Zahlen streamen über das Promise nach.
 */
export default function ObjekteLayout({ children }: { children: React.ReactNode }) {
  return (
    <ObjekteRahmenProvider daten={ladeObjekteUebersicht()}>
      <ObjekteRail />
      {/* Top-Bar und Inhalt füllen zusammen <main>: eine Seite mit eigener voller Mindesthöhe wäre um die Bar zu hoch */}
      <div className="flex min-h-full flex-col">
        <ObjekteTopBar />
        <ObjekteAnsichtPille />
        {children}
      </div>
    </ObjekteRahmenProvider>
  );
}
