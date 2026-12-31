"use client";

import { Building2, Home } from "lucide-react";
import { SecondaryRail, RailSection, RailNavItem } from "@/components/dashboard/shell";
import { HAUS_WANDERT } from "@/components/houses/gebaeude/uebergang";
import { LISTEN_PFAD, OBJEKTE_ANSICHTEN, useObjekteListe } from "./ansichten";
import { ObjekteKennzahlen } from "./objekte-kennzahlen";
import { useObjekteRahmen, type ObjekteListe, type ObjekteSteuerung } from "./objekte-rahmen";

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
 * Häuserliste, Wohnungsliste, Haus und Wohnung stehen. "Bestand" wählt, was gezeigt wird, "Ansicht" wie. Die Zahlen
 * streamen nach, die Filter erscheinen, solange eine Liste ihre Steuerung gemeldet hat.
 */
export function ObjekteRail() {
  const { pathname, liste, steuerung } = useObjekteListe();
  const haeuserTab = useObjekteRahmen()?.haeuserTab;
  const imHaus = pathname.startsWith("/haeuser/");
  // Aus einem Haus führen die Ansichten zurück zu den Häusern
  const ansichtenVon: ObjekteListe = liste ?? "haeuser";

  return (
    <SecondaryRail title="Objekte">
      {/* In Haus und Wohnung steht das Gebäude schon groß im Kopf der Seite */}
      <ObjekteKennzahlen mitHaus={!imHaus} />

      <RailSection label="Bestand">
        <RailNavItem
          icon={Building2}
          label="Häuser"
          active={liste === "haeuser" || imHaus}
          href={LISTEN_PFAD.haeuser}
          transitionTypes={imHaus && haeuserTab === "portfolio" ? HAUS_WANDERT : undefined}
        />
        <RailNavItem icon={Home} label="Wohnungen" active={liste === "wohnungen"} href={LISTEN_PFAD.wohnungen} />
      </RailSection>

      <RailSection label="Ansicht">
        {OBJEKTE_ANSICHTEN[ansichtenVon].map(({ tab, label, icon }) => (
          <RailNavItem
            key={tab}
            icon={icon}
            label={label}
            active={steuerung?.tab === tab}
            // Auf der offenen Liste schaltet der Eintrag die Seite um (ohne Navigation), sonst ist er ein Link
            {...(steuerung
              ? { onClick: () => steuerung.setTab(tab) }
              : {
                  href: `${LISTEN_PFAD[ansichtenVon]}?tab=${tab}`,
                  transitionTypes: imHaus && tab === "portfolio" ? HAUS_WANDERT : undefined,
                })}
          />
        ))}
      </RailSection>

      {steuerung && steuerung.tab !== "overview" && <FilterAbschnitt steuerung={steuerung} />}
    </SecondaryRail>
  );
}
