"use client";

import { usePathname } from "next/navigation";
import { BarChart3, Map as Karte, Table2, type LucideIcon } from "lucide-react";
import { useObjekteRahmen, type ObjekteListe } from "./objekte-rahmen";

export const LISTEN_PFAD: Record<ObjekteListe, string> = { haeuser: "/haeuser", wohnungen: "/wohnungen" };

interface ObjekteAnsicht {
  tab: string;
  label: string;
  icon: LucideIcon;
}

/** Wie der Bestand gezeigt wird. Für Wohnungen gibt es keine Karte: sie stehen im gezeichneten Haus. */
export const OBJEKTE_ANSICHTEN: Record<ObjekteListe, ObjekteAnsicht[]> = {
  haeuser: [
    { tab: "portfolio", label: "Karte", icon: Karte },
    { tab: "houses", label: "Tabelle", icon: Table2 },
    { tab: "overview", label: "Auswertung", icon: BarChart3 },
  ],
  wohnungen: [
    { tab: "apartments", label: "Tabelle", icon: Table2 },
    { tab: "overview", label: "Auswertung", icon: BarChart3 },
  ],
};

/** Die offene Liste (nicht ein einzelnes Haus) und, sobald ihre Seite geladen ist, deren Steuerung. */
export function useObjekteListe() {
  const pathname = usePathname() ?? "";
  const steuerung = useObjekteRahmen()?.steuerung ?? null;
  const liste: ObjekteListe | null =
    pathname === LISTEN_PFAD.haeuser ? "haeuser" : pathname === LISTEN_PFAD.wohnungen ? "wohnungen" : null;
  return { pathname, liste, steuerung: steuerung?.liste === liste ? steuerung : null };
}
