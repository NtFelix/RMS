"use client";

import { AuswertungAnsicht } from "@/components/objekte/auswertung/auswertung";
import { useTabParams } from "@/hooks/use-tab-params";
import type { Auswertung } from "@/lib/objekte-auswertung";
import type { HaeuserListe } from "@/lib/server/haeuser-liste";
import { useObjekteSteuerung, type ObjekteTab } from "@/components/objekte/objekte-rahmen";
import { HaeuserLadefehler } from "../haeuser/ladefehler";
import { HaeuserKarte } from "./karte";
import { AuswertungLeiste } from "./leiste";

const ALLE_TABS = ["karte", "overview"] as const;
const NUR_UEBERSICHT = ["overview"] as const;

function Uebersicht({ auswertung, darfAnlegen, setTab }: {
  auswertung: Auswertung | null;
  /** null ohne haeuser:ansehen: dann fehlt auch die Schaltfläche */
  darfAnlegen: boolean | null;
  setTab?: (tab: ObjekteTab) => void;
}) {
  useObjekteSteuerung({ seite: "objekte", tab: "overview", setTab });
  return (
    <>
      {darfAnlegen !== null && <AuswertungLeiste darfAnlegen={darfAnlegen} />}
      {auswertung ? (
        <AuswertungAnsicht auswertung={auswertung} />
      ) : (
        <div role="alert" className="p-8 text-center text-muted-foreground">
          Fehler beim Laden der Übersicht. Bitte versuchen Sie es später erneut.
        </div>
      )}
    </>
  );
}

function KarteLadefehler({ setTab }: { setTab: (tab: ObjekteTab) => void }) {
  useObjekteSteuerung({ seite: "objekte", tab: "karte", setTab });
  return <HaeuserLadefehler />;
}

export function ObjekteClientView({ haeuser, auswertung }: { haeuser: HaeuserListe; auswertung: Auswertung | null }) {
  const mitKarte = haeuser.status !== "keinRecht";
  const [tab, setTab] = useTabParams<ObjekteTab>(mitKarte ? "karte" : "overview", mitKarte ? ALLE_TABS : NUR_UEBERSICHT);

  if (tab === "overview" || !mitKarte) {
    return (
      <Uebersicht
        auswertung={auswertung}
        darfAnlegen={mitKarte ? haeuser.status === "ok" && haeuser.rechte.canCreate : null}
        // Ohne Karte gibt es nichts umzuschalten; die Einträge der Leiste bleiben Links
        setTab={mitKarte ? setTab : undefined}
      />
    );
  }
  if (haeuser.status === "fehler") return <KarteLadefehler setTab={setTab} />;
  return <HaeuserKarte haeuser={haeuser.haeuser} rechte={haeuser.rechte} setTab={setTab} />;
}
