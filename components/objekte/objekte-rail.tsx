"use client";

import { Suspense } from "react";
import { usePathname } from "next/navigation";
import { BarChart3, Building, Building2, Home, Key, TreePine } from "lucide-react";
import { SecondaryRail, RailSection, RailNavItem, RailStats, RailStat, RailMeter } from "@/components/dashboard/shell";
import { Skeleton } from "@/components/ui/skeleton";
import { HAUS_WANDERT } from "@/components/houses/gebaeude/uebergang";
import { useObjekteDaten, useObjekteRahmen, type ObjekteListe, type ObjekteSteuerung } from "./objekte-rahmen";
import type { ObjekteUebersicht } from "@/lib/server/objekte-uebersicht";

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

const zahlFormat = new Intl.NumberFormat("de-DE");
const euroFormat = new Intl.NumberFormat("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Zahl aus den Serverdaten; bis sie da ist ein Platzhalter in Zeilenhöhe (Beschriftungen stehen sofort). */
function Kennzahl({ wert }: { wert: (daten: ObjekteUebersicht) => string }) {
  return (
    <Suspense fallback={<Skeleton className="inline-block h-4 w-8 align-middle" />}>
      <KennzahlWert wert={wert} />
    </Suspense>
  );
}

function KennzahlWert({ wert }: { wert: (daten: ObjekteUebersicht) => string }) {
  const daten = useObjekteDaten();
  return <>{daten.verfuegbar ? wert(daten) : "–"}</>;
}

function Belegung() {
  const daten = useObjekteDaten();
  if (daten.wohnungen === 0) return null;
  return <RailMeter embedded label="Belegung" value={(daten.wohnungen - daten.freieWohnungen) / daten.wohnungen} />;
}

function KennzahlenAbschnitt() {
  return (
    <RailSection label="Übersicht">
      <RailStats>
        <RailStat
          label="Häuser gesamt"
          value={<Kennzahl wert={(d) => zahlFormat.format(d.haeuser)} />}
          icon={<Building className="size-4 text-muted-foreground" />}
        />
        <RailStat
          label="Wohnungen gesamt"
          value={<Kennzahl wert={(d) => zahlFormat.format(d.wohnungen)} />}
          icon={<Home className="size-4 text-muted-foreground" />}
        />
        <RailStat
          label="Freie Wohnungen"
          value={<Kennzahl wert={(d) => zahlFormat.format(d.freieWohnungen)} />}
          icon={<Key className="size-4 text-muted-foreground" />}
        />
        <RailStat
          label="Ø Miete pro m²"
          value={<Kennzahl wert={(d) => `${euroFormat.format(d.mieteProQm)} €`} />}
          icon={<BarChart3 className="size-4 text-muted-foreground" />}
        />
        <Suspense fallback={null}>
          <Belegung />
        </Suspense>
      </RailStats>
    </RailSection>
  );
}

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
      <KennzahlenAbschnitt />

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
