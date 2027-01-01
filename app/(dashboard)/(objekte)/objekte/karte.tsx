"use client";

import { HouseContextMenu } from "@/components/houses/house-context-menu";
import { Portfolio, type HausHuelle } from "@/components/houses/gebaeude/portfolio";
import { useObjekteSteuerung, type ObjekteTab } from "@/components/objekte/objekte-rahmen";
import type { House } from "@/components/tables/house-table";
import type { HaeuserRechte } from "@/lib/server/haeuser-liste";
import { HaeuserWerkzeuge } from "../haeuser/components/haeuser-houses-tab";
import { useHaeuserListe } from "../haeuser/components/use-haeuser-liste";

const nichts = () => {};

/** Die Häuser als Karte; Suche und Filter teilt sie mit der Tabelle auf /haeuser. */
export function HaeuserKarte({ haeuser, rechte, setTab }: {
  haeuser: House[];
  rechte: HaeuserRechte;
  setTab: (tab: ObjekteTab) => void;
}) {
  // Nach dem Anlegen, Ändern oder Löschen liefert die Server Action die Seite neu, einen eigenen Reload braucht es nicht
  const { werkzeuge, steuerung, portfolio, bearbeiten } = useHaeuserListe(haeuser, rechte, nichts);
  useObjekteSteuerung({ seite: "objekte", tab: "karte", setTab, ...steuerung });

  // Rechtsklick auf ein Haus: dasselbe Menü wie auf einer Tabellenzeile
  const mitKontextmenue: HausHuelle = ({ id }, link) => {
    const house = haeuser.find((h) => h.id === id);
    if (!house) return link;
    return (
      <HouseContextMenu house={house} onEdit={() => bearbeiten(house)} onRefresh={nichts} canEdit={rechte.canEdit} canDelete={rechte.canDelete}>
        {link}
      </HouseContextMenu>
    );
  };

  return (
    <>
      <HaeuserWerkzeuge breadcrumbs={[{ label: "Objekte" }]} {...werkzeuge} />
      <div className="flex flex-1 flex-col p-4 sm:p-6">
        <Portfolio haeuser={portfolio} gefiltert={haeuser.length > 0} hausHuelle={mitKontextmenue} />
      </div>
    </>
  );
}
