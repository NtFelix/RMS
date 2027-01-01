"use client";

import { usePathname } from "next/navigation";
import { BarChart3, Building2, Home, Map as Karte, type LucideIcon } from "lucide-react";
import { SecondaryRail, RailSection, RailNavItem } from "@/components/dashboard/shell";
import { HAEUSER_START, type HaeuserAnsicht } from "@/components/houses/ansicht";
import { HAUS_WANDERT } from "@/components/houses/gebaeude/uebergang";
import { ObjekteKennzahlen } from "./objekte-kennzahlen";
import { useObjekteRahmen, type ObjekteListe, type ObjekteSteuerung } from "./objekte-rahmen";

const UEBERSICHT_PFAD = "/objekte/uebersicht";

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

/** Karte und Häuser sind zwei Ansichten von /haeuser. */
const HAEUSER_EINTRAEGE: { tab: HaeuserAnsicht; label: string; icon: LucideIcon }[] = [
  { tab: "portfolio", label: "Karte", icon: Karte },
  { tab: "houses", label: "Häuser", icon: Building2 },
];

/**
 * Sekundäre Leiste für Häuser und Wohnungen. Liegt im Layout der Route Group, bleibt also beim Wechsel zwischen den
 * Ansichten, einem Haus und einer Wohnung stehen. Die Zahlen streamen nach, die Filter erscheinen, solange eine Liste
 * ihre Steuerung gemeldet hat.
 */
export function ObjekteRail() {
  const pathname = usePathname() ?? "";
  const rahmen = useObjekteRahmen();
  const imHaus = pathname.startsWith("/haeuser/");
  const liste: ObjekteListe | null = pathname === "/haeuser" ? "haeuser" : pathname === "/wohnungen" ? "wohnungen" : null;
  const steuerung = rahmen?.steuerung && rahmen.steuerung.liste === liste ? rahmen.steuerung : null;
  // Im Haus bleibt die Ansicht markiert, aus der man kam; dorthin führt auch die Breadcrumb
  const haeuserTab = liste === "haeuser" || imHaus ? (steuerung?.tab ?? rahmen?.haeuserTab ?? HAEUSER_START) : null;

  return (
    <SecondaryRail title="Objekte">
      {/* In Haus und Wohnung steht das Gebäude schon groß im Kopf der Seite */}
      <ObjekteKennzahlen mitHaus={!imHaus} />

      <RailSection label="Ansichten">
        {HAEUSER_EINTRAEGE.map(({ tab, label, icon }) => (
          <RailNavItem
            key={tab}
            icon={icon}
            label={label}
            active={haeuserTab === tab}
            // Auf der offenen Häuserseite schaltet der Eintrag sie um (ohne Navigation), sonst ist er ein Link. Die
            // gewählte Ansicht steht sofort im Rahmen: Markierung und Platzhalter stimmen schon beim Laden.
            {...(steuerung?.setTab
              ? { onClick: () => steuerung.setTab?.(tab) }
              : {
                  href: `/haeuser?tab=${tab}`,
                  onClick: () => rahmen?.setHaeuserTab(tab),
                  transitionTypes: imHaus && tab === "portfolio" ? HAUS_WANDERT : undefined,
                })}
          />
        ))}
        <RailNavItem icon={Home} label="Wohnungen" active={liste === "wohnungen"} href="/wohnungen" />
        <RailNavItem icon={BarChart3} label="Übersicht" active={pathname === UEBERSICHT_PFAD} href={UEBERSICHT_PFAD} />
      </RailSection>

      {steuerung && <FilterAbschnitt steuerung={steuerung} />}
    </SecondaryRail>
  );
}
