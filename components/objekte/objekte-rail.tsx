"use client";

import { usePathname } from "next/navigation";
import { BarChart3, Building2, Home, Map as Karte } from "lucide-react";
import { SecondaryRail, RailSection, RailNavItem } from "@/components/dashboard/shell";
import { HAUS_WANDERT } from "@/components/houses/gebaeude/uebergang";
import { ObjekteKennzahlen } from "./objekte-kennzahlen";
import { useObjekteRahmen, type ObjekteSeite, type ObjekteSteuerung, type ObjekteTab } from "./objekte-rahmen";

const HAEUSER_FILTER = [
  { value: "all", label: "Alle Häuser" },
  { value: "full", label: "Voll belegt" },
  { value: "vacant", label: "Mit freien Wohnungen" },
];

const FILTER: Record<ObjekteSeite, { value: string; label: string }[]> = {
  objekte: HAEUSER_FILTER,
  haeuser: HAEUSER_FILTER,
  wohnungen: [
    { value: "all", label: "Alle Wohnungen" },
    { value: "free", label: "Freie Wohnungen" },
    { value: "rented", label: "Vermietete Wohnungen" },
  ],
};

function FilterAbschnitt({ steuerung }: { steuerung: ObjekteSteuerung }) {
  return (
    <RailSection label="Filter">
      {FILTER[steuerung.seite].map(({ value, label }) => (
        <RailNavItem
          key={value}
          data-testid={`filter-${value}`}
          label={label}
          active={steuerung.filter === value}
          count={steuerung.filterCounts?.[value]}
          onClick={() => steuerung.setFilter?.(value)}
        />
      ))}
    </RailSection>
  );
}

/**
 * Sekundäre Leiste der Objekte. Liegt im Layout der Route Group, bleibt also beim Wechsel zwischen den Ansichten, einem
 * Haus und einer Wohnung stehen. Die Zahlen streamen nach, die Filter erscheinen, sobald eine Liste sie gemeldet hat.
 */
export function ObjekteRail() {
  const pathname = usePathname() ?? "";
  const rahmen = useObjekteRahmen();
  const imHaus = pathname.startsWith("/haeuser/");
  const steuerung = rahmen?.steuerung && pathname === `/${rahmen.steuerung.seite}` ? rahmen.steuerung : null;
  const objekteTab = pathname === "/objekte" ? (steuerung?.tab ?? rahmen?.objekteTab ?? "karte") : null;

  // Auf /objekte schaltet der Eintrag den Tab um (ohne Navigation), sonst ist er ein Link dorthin. Der gewählte Tab
  // steht sofort im Rahmen: Markierung und Platzhalter stimmen schon beim Laden.
  const tabEintrag = (tab: ObjekteTab, href: string) => {
    const setTab = steuerung?.setTab;
    return {
      active: objekteTab === tab,
      ...(setTab ? { onClick: () => setTab(tab) } : { href, onClick: () => rahmen?.setObjekteTab(tab) }),
    };
  };

  return (
    <SecondaryRail title="Objekte">
      {/* In Haus und Wohnung steht das Gebäude schon groß im Kopf der Seite */}
      <ObjekteKennzahlen mitHaus={!imHaus} />

      <RailSection label="Ansichten">
        <RailNavItem icon={Karte} label="Karte" transitionTypes={imHaus ? HAUS_WANDERT : undefined} {...tabEintrag("karte", "/objekte")} />
        {/* Haus und Wohnung liegen unter /haeuser */}
        <RailNavItem icon={Building2} label="Häuser" active={pathname === "/haeuser" || imHaus} href="/haeuser" />
        <RailNavItem icon={Home} label="Wohnungen" active={pathname === "/wohnungen"} href="/wohnungen" />
        <RailNavItem icon={BarChart3} label="Übersicht" {...tabEintrag("overview", "/objekte?tab=overview")} />
      </RailSection>

      {steuerung?.setFilter && <FilterAbschnitt steuerung={steuerung} />}
    </SecondaryRail>
  );
}
