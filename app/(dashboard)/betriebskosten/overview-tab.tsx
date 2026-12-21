"use client";

import { LazyMotion, domMax } from "framer-motion";
import type { Haus } from "../../../lib/data-fetching";
import type { OptimizedNebenkosten } from "@/types/optimized-betriebskosten";
import type { FinanceSimple, OverviewStats, TenantSimple } from "./overview/types";
import { useWohnungen } from "./overview/use-wohnungen";
import { CoverageCard } from "./overview/coverage-card";
import { CategoryDistributionCard, HouseShareCard } from "./overview/donut-cards";
import { CostDevelopmentCard } from "./overview/cost-development-card";
import { AuditCard } from "./overview/audit-card";
import { EnergyTrendCard } from "./overview/energy-trend-card";
import { DeadlineRadarCard } from "./overview/deadline-radar-card";
import { SaldoPrognosisCard } from "./overview/saldo-prognosis-card";

export type { TenantSimple, FinanceSimple, OverviewStats } from "./overview/types";

// Eigene Datei, damit recharts und framer-motion nur beim Öffnen der Übersicht geladen werden (next/dynamic im
// client-wrapper): die Tabellen-Ansicht (Standard) braucht beides nicht. Auch die Auswertungen (Prognose,
// Kostenanalyse, Audit) laufen nur hier, nicht bei jedem Aufruf der Seite. Die Karten und ihre Berechnungen liegen
// in ./overview/. Layout-Animation der Zeitraum-Auswahl (layoutId) braucht die Layout-Features von domMax.

interface BetriebskostenOverviewProps {
  nebenkosten: OptimizedNebenkosten[];
  haeuser: Haus[];
  tenants: TenantSimple[];
  finances: FinanceSimple[];
  stats: OverviewStats;
  /** Öffnet das Fenster "Neue Abrechnung" für das Haus. */
  onCreateForHouse: (houseId: string) => void;
}

export default function BetriebskostenOverview({ nebenkosten, haeuser, tenants, finances, stats, onCreateForHouse }: BetriebskostenOverviewProps) {
  const wohnungen = useWohnungen();

  return (
    <LazyMotion features={domMax}>
      <div className="flex flex-col gap-6 sm:gap-8 animate-in fade-in duration-300">
        {/* Objekt-Abdeckung und Verteilung nach Kostenarten */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <CoverageCard
            housesCoverage={stats.housesCoverage}
            houseCount={haeuser.length}
            uncoveredHouses={stats.uncoveredHouses}
            onCreateForHouse={onCreateForHouse}
          />
          <CategoryDistributionCard categoryTotals={stats.categoryTotals} totalCosts={stats.totalCosts} />
        </div>

        {/* Kostenanteil nach Häusern und Entwicklung über die Jahre */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <HouseShareCard nebenkosten={nebenkosten} />
          <CostDevelopmentCard nebenkosten={nebenkosten} />
        </div>

        {/* Plausibilitäts-Audit und Energie- vs. Betriebskosten */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <AuditCard nebenkosten={nebenkosten} haeuser={haeuser} />
          <EnergyTrendCard nebenkosten={nebenkosten} />
        </div>

        {/* Verjährungs-Radar und Saldo-Prognose */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <DeadlineRadarCard nebenkosten={nebenkosten} haeuser={haeuser} onCreateForHouse={onCreateForHouse} />
          <SaldoPrognosisCard nebenkosten={nebenkosten} tenants={tenants} finances={finances} wohnungen={wohnungen} />
        </div>
      </div>
    </LazyMotion>
  );
}
