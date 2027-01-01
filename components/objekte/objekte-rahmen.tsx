"use client";

import { createContext, use, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useState } from "react";
import type { ObjekteUebersicht } from "@/lib/server/objekte-uebersicht";
import type { PortfolioHaus } from "@/components/houses/gebaeude/insel";

/**
 * Gemeinsamer Rahmen von /objekte, /haeuser und /wohnungen (Route Group "(objekte)"): Rail und Top-Bar mit Breadcrumb hängen
 * am Layout und bleiben beim Seitenwechsel stehen. Die Seiten bleiben Eigentümer ihrer Ansicht und ihres Filters und
 * melden beides hier an (useObjekteSteuerung); die Rail liest es und schaltet über die gemeldeten Setter um. Werkzeuge
 * und Aktionen der Seite landen per Portal in der festen Top-Bar (ObjektePageBar).
 */

export type ObjekteSeite = "objekte" | "haeuser" | "wohnungen";

/** Tabs von /objekte: die Karte ohne Zusatz, die Übersicht mit ?tab=overview wie auf den anderen Seiten. */
export type ObjekteTab = "karte" | "overview";

/** Was eine Seite der Rail meldet. */
export interface ObjekteSteuerung {
  seite: ObjekteSeite;
  /** Nur /objekte hat Tabs. */
  tab?: ObjekteTab;
  setTab?: (tab: ObjekteTab) => void;
  /** Filter der Liste; die Übersicht hat keine. */
  filter?: string;
  setFilter?: (filter: string) => void;
  /** Zähler der Filter-Einträge, aus den Daten der Seite (gleiche Prädikate wie die Tabelle). */
  filterCounts?: Record<string, number>;
}

/** Suche und Filter der Häuser, gemeinsam für Karte und Tabelle. */
export interface HaeuserSuche {
  filter: string;
  searchQuery: string;
  cityFilter: string[];
}

const KEINE_SUCHE: HaeuserSuche = { filter: "all", searchQuery: "", cityFilter: [] };

/** Was Karte und Häusertabelle schon über ein Haus wissen; die Hausansicht zeigt es, bis ihre eigenen Daten da sind. */
export interface HausVorschau {
  id: string;
  name: string;
  anschrift: string;
  /** Je Wohnung: vermietet? In der Reihenfolge von sortiereFuerGebaeude. */
  belegung: boolean[];
}

interface ObjekteRahmenValue {
  hausVorschau: ReadonlyMap<string, HausVorschau>;
  setHausVorschau: (vorschau: ReadonlyMap<string, HausVorschau>) => void;
  /** Häuser, die das Portfolio zuletzt gezeigt hat (nach Suche und Filter). */
  portfolio: readonly PortfolioHaus[];
  setPortfolio: (haeuser: readonly PortfolioHaus[]) => void;
  /** Tab, der gerade in der Rail angeklickt wurde und noch lädt: Markierung und Platzhalter stimmen damit sofort. */
  objekteTab: ObjekteTab | null;
  setObjekteTab: (tab: ObjekteTab | null) => void;
  haeuserSuche: HaeuserSuche;
  setHaeuserSuche: React.Dispatch<React.SetStateAction<HaeuserSuche>>;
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
  const [steuerung, setSteuerungRoh] = useState<ObjekteSteuerung | null>(null);
  const [objekteTab, setObjekteTab] = useState<ObjekteTab | null>(null);
  const [haeuserSuche, setHaeuserSuche] = useState(KEINE_SUCHE);
  const [hausVorschau, setHausVorschau] = useState<ReadonlyMap<string, HausVorschau>>(() => new Map());
  const [portfolio, setPortfolio] = useState<readonly PortfolioHaus[]>([]);
  const setSteuerung = useCallback((neu: ObjekteSteuerung | null) => {
    setSteuerungRoh(neu);
    // Die Seite ist da und meldet ihren Tab selbst; ein späterer Besuch beginnt wieder mit der Karte
    if (neu?.tab) setObjekteTab(null);
  }, []);
  const [toolsNode, setToolsNode] = useState<HTMLElement | null>(null);
  const [actionsNode, setActionsNode] = useState<HTMLElement | null>(null);

  const value = useMemo<ObjekteRahmenValue>(
    () => ({
      daten,
      steuerung,
      setSteuerung,
      toolsNode,
      actionsNode,
      setToolsNode,
      setActionsNode,
      hausVorschau,
      setHausVorschau,
      portfolio,
      setPortfolio,
      objekteTab,
      setObjekteTab,
      haeuserSuche,
      setHaeuserSuche,
    }),
    [daten, steuerung, setSteuerung, toolsNode, actionsNode, hausVorschau, portfolio, objekteTab, haeuserSuche],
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
 * Meldet Tab und Filter einer Seite an den Rahmen, solange sie gezeigt wird. Layout-Effekt: die Rail
 * zeigt die richtige Ansicht im selben Frame wie die Seite. Ohne Rahmen (Test einer einzelnen Seite) passiert nichts.
 */
export function useObjekteSteuerung(steuerung: ObjekteSteuerung) {
  const setSteuerung = useContext(ObjekteRahmenContext)?.setSteuerung;
  const { seite, tab, setTab, filter, setFilter, filterCounts } = steuerung;
  const countsKey = JSON.stringify(filterCounts);

  useLayoutEffect(() => {
    if (!setSteuerung) return;
    setSteuerung({ seite, tab, setTab, filter, setFilter, filterCounts: countsKey && JSON.parse(countsKey) });
  }, [setSteuerung, seite, tab, setTab, filter, setFilter, countsKey]);

  // Beim Verlassen der Seite abmelden: die Rail blendet ihre Filter dann aus
  useLayoutEffect(() => {
    if (!setSteuerung) return;
    return () => setSteuerung(null);
  }, [setSteuerung]);
}

/** Suche und Filter der Häuser; bleiben beim Wechsel zwischen Karte, Tabelle und einem Haus stehen. */
export function useHaeuserSuche() {
  const rahmen = useContext(ObjekteRahmenContext);
  // Ohne Rahmen (Test einer einzelnen Seite) merkt sich die Seite sie selbst
  const eigene = useState(KEINE_SUCHE);
  return rahmen ? ([rahmen.haeuserSuche, rahmen.setHaeuserSuche] as const) : eigene;
}

/** Hinterlegt die Häuser der Liste als Vorschau für die Hausansicht und das gezeigte Portfolio für die Rückkehr. */
export function useHausVorschau(haeuser: readonly HausVorschau[], portfolio: readonly PortfolioHaus[]) {
  const rahmen = useContext(ObjekteRahmenContext);
  const setHausVorschau = rahmen?.setHausVorschau;
  const setPortfolio = rahmen?.setPortfolio;
  useEffect(() => {
    setHausVorschau?.(new Map(haeuser.map((h) => [h.id, h])));
  }, [setHausVorschau, haeuser]);
  useEffect(() => setPortfolio?.(portfolio), [setPortfolio, portfolio]);
}
