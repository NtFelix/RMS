"use client";

import { createContext, use, useContext, useLayoutEffect, useMemo, useState } from "react";
import type { ObjekteUebersicht } from "@/lib/server/objekte-uebersicht";

/**
 * Gemeinsamer Rahmen von /haeuser und /wohnungen (Route Group "(objekte)"): Rail und Top-Bar mit Breadcrumb hängen
 * am Layout und bleiben beim Seitenwechsel stehen. Die Seiten bleiben Eigentümer ihrer Ansicht und ihres Filters und
 * melden beides hier an (useObjekteSteuerung); die Rail liest es und schaltet über die gemeldeten Setter um. Werkzeuge
 * und Aktionen der Seite landen per Portal in der festen Top-Bar (ObjektePageBar).
 */

export type ObjekteListe = "haeuser" | "wohnungen";

/** Was eine Listen-Seite (Häuser- oder Wohnungstabelle) der Rail meldet. */
export interface ObjekteSteuerung {
  liste: ObjekteListe;
  tab: string;
  setTab: (tab: string) => void;
  filter: string;
  setFilter: (filter: string) => void;
  /** Zähler der Filter-Einträge, aus den Daten der Seite (gleiche Prädikate wie die Tabelle). */
  filterCounts: Record<string, number>;
}

interface ObjekteRahmenValue {
  daten: Promise<ObjekteUebersicht> | ObjekteUebersicht;
  steuerung: ObjekteSteuerung | null;
  setSteuerung: (steuerung: ObjekteSteuerung | null) => void;
  toolsNode: HTMLElement | null;
  actionsNode: HTMLElement | null;
  setToolsNode: (node: HTMLElement | null) => void;
  setActionsNode: (node: HTMLElement | null) => void;
}

const ObjekteRahmenContext = createContext<ObjekteRahmenValue | null>(null);

export function ObjekteRahmenProvider({
  daten,
  children,
}: {
  /** Vom Server-Layout als Promise gereicht (streamt nach), in Tests als fertiger Wert. */
  daten: Promise<ObjekteUebersicht> | ObjekteUebersicht;
  children: React.ReactNode;
}) {
  const [steuerung, setSteuerung] = useState<ObjekteSteuerung | null>(null);
  const [toolsNode, setToolsNode] = useState<HTMLElement | null>(null);
  const [actionsNode, setActionsNode] = useState<HTMLElement | null>(null);

  const value = useMemo<ObjekteRahmenValue>(
    () => ({ daten, steuerung, setSteuerung, toolsNode, actionsNode, setToolsNode, setActionsNode }),
    [daten, steuerung, toolsNode, actionsNode],
  );
  return <ObjekteRahmenContext.Provider value={value}>{children}</ObjekteRahmenContext.Provider>;
}

/** Der Rahmen, oder null außerhalb des Layouts (z. B. eine Seite allein im Test). */
export function useObjekteRahmen() {
  return useContext(ObjekteRahmenContext);
}

/** Kennzahlen und Namen des Rahmens; suspendiert, bis der Server sie geliefert hat. */
export function useObjekteDaten(): ObjekteUebersicht {
  const rahmen = useContext(ObjekteRahmenContext);
  if (!rahmen) throw new Error("useObjekteDaten außerhalb von ObjekteRahmenProvider");
  // use() darf bedingt aufgerufen werden: ein fertiger Wert (Tests) braucht kein Suspense
  return rahmen.daten instanceof Promise ? use(rahmen.daten) : rahmen.daten;
}

/**
 * Meldet Ansicht und Filter einer Listen-Seite an den Rahmen, solange sie gezeigt wird. Layout-Effekt: die Rail
 * zeigt die richtige Ansicht im selben Frame wie die Seite. Ohne Rahmen (Test einer einzelnen Seite) passiert nichts.
 */
export function useObjekteSteuerung(steuerung: ObjekteSteuerung) {
  const setSteuerung = useContext(ObjekteRahmenContext)?.setSteuerung;
  const { liste, tab, setTab, filter, setFilter, filterCounts } = steuerung;
  const countsKey = JSON.stringify(filterCounts);

  useLayoutEffect(() => {
    if (!setSteuerung) return;
    setSteuerung({ liste, tab, setTab, filter, setFilter, filterCounts: JSON.parse(countsKey) });
  }, [setSteuerung, liste, tab, setTab, filter, setFilter, countsKey]);

  // Beim Verlassen der Seite abmelden: die Rail blendet ihre Filter dann aus
  useLayoutEffect(() => {
    if (!setSteuerung) return;
    return () => setSteuerung(null);
  }, [setSteuerung]);
}
