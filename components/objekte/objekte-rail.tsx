"use client";

import { usePathname } from "next/navigation";
import { BarChart3, Building2, Home, TreePine } from "lucide-react";
import { SecondaryRail, RailSection, RailNavItem } from "@/components/dashboard/shell";
import { HAUS_WANDERT } from "@/components/houses/gebaeude/uebergang";
import { ObjekteKennzahlen } from "./objekte-kennzahlen";
import { useObjekteRahmen, type ObjekteListe, type ObjekteSteuerung } from "./objekte-rahmen";

const LISTEN_PFAD: Record<ObjekteListe, string> = { haeuser: "/haeuser", wohnungen: "/wohnungen" };
const LISTEN: ObjekteListe[] = ["haeuser", "wohnungen"];
const LISTEN_TAB: Record<ObjekteListe, string> = { haeuser: "houses", wohnungen: "apartments" };

const FILTER: Record<ObjekteListe, { value: string; label: string }[]> = {
  haeuser: [
    { value: "all", label: "Alle Häuser" },
    { value: "full", label: "Voll belegt" },
    { value: "vacant", label: "Mit freien Wohnungen" },
  ],
  wohnungen: [
    { value: "all", label: "Alle Wohnungen" },
    { value: "free", label: "Freie Wohnungen" },
    { value: "rented", label: "Vermietete Wohnungen" },
  ],
};

function FilterAbschnitt({ steuerung }: { steuerung: ObjekteSteuerung }) {
  return (
    <RailSection label="Filter">
      {FILTER[steuerung.liste].map(({ value, label }) => (
        <RailNavItem
          key={value}
          data-testid={`filter-${value}`}
          label={label}
          active={steuerung.filter === value}
          count={steuerung.filterCounts[value]}
          onClick={() => steuerung.setFilter(value)}
        />
      ))}
    </RailSection>
  );
}

/**
 * Sekundäre Leiste für Häuser und Wohnungen. Liegt im Layout der Route Group, bleibt also beim Wechsel zwischen
 * Häuserliste, Wohnungsliste, Haus und Wohnung stehen. Ansichten und Beschriftungen sind sofort da, nur die Zahlen
 * streamen nach. Die Filter erscheinen, solange eine Liste ihre Steuerung gemeldet hat.
 */
export function ObjekteRail() {
  const pathname = usePathname() ?? "";
  const steuerung = useObjekteRahmen()?.steuerung ?? null;

  // Welche Liste gerade offen ist und ob ihre Tabelle (nicht die Übersicht) gezeigt wird
  const aktuelleListe: ObjekteListe | null =
    LISTEN.find((liste) => LISTEN_PFAD[liste] === pathname) ?? null;
  const aktiveSteuerung = steuerung && steuerung.liste === aktuelleListe ? steuerung : null;
  const zeigtUebersicht = aktiveSteuerung?.tab === "overview";
  const zeigtPortfolio = aktiveSteuerung?.liste === "haeuser" && aktiveSteuerung.tab === "portfolio";

  // Auf der eigenen Liste schaltet ein Eintrag die Ansicht der Seite um (ohne Navigation), sonst ist er ein Link
  const listenEintrag = (liste: ObjekteListe) =>
    aktiveSteuerung && aktuelleListe === liste
      ? { onClick: () => aktiveSteuerung.setTab(LISTEN_TAB[liste]) }
      : { href: LISTEN_PFAD[liste] };

  const haeuserAktiv =
    (pathname === "/haeuser" && !zeigtUebersicht && !zeigtPortfolio) || pathname.startsWith("/haeuser/");
  const wohnungenAktiv = pathname === "/wohnungen" && !zeigtUebersicht;

  return (
    <SecondaryRail title="Objekte">
      {/* In Haus und Wohnung steht das Gebäude schon groß im Kopf der Seite */}
      <ObjekteKennzahlen mitHaus={!pathname.startsWith("/haeuser/")} />

      <RailSection label="Ansichten">
        <RailNavItem icon={Building2} label="Häuser" active={haeuserAktiv} {...listenEintrag("haeuser")} />
        <RailNavItem icon={Home} label="Wohnungen" active={wohnungenAktiv} {...listenEintrag("wohnungen")} />
        <RailNavItem
          icon={TreePine}
          label="Portfolio"
          active={zeigtPortfolio}
          {...(aktiveSteuerung?.liste === "haeuser"
            ? { onClick: () => aktiveSteuerung.setTab("portfolio") }
            : { href: "/haeuser?tab=portfolio", transitionTypes: HAUS_WANDERT })}
        />
        <RailNavItem
          icon={BarChart3}
          label="Übersicht"
          active={!!zeigtUebersicht}
          {...(aktiveSteuerung
            ? { onClick: () => aktiveSteuerung.setTab("overview") }
            : { href: "/haeuser?tab=overview" })}
        />
      </RailSection>

      {aktiveSteuerung && !zeigtUebersicht && <FilterAbschnitt steuerung={aktiveSteuerung} />}
    </SecondaryRail>
  );
}
