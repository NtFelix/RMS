"use client"

import { Building2, CheckSquare, FileSpreadsheet, Home, Users, Wallet } from "lucide-react"
import {
  PageTopBar,
  RailNavItem,
  RailSection,
  RailStat,
  RailStats,
  SecondaryRail,
} from "@/components/dashboard/shell"
import { TenantPaymentBento } from "@/components/tenants/tenant-payment-bento"
import { LastTransactionsContainer } from "@/components/finance/last-transactions-container"
import { NebenkostenChart, OccupancyChart, RevenueExpensesChart } from "@/components/dashboard/dashboard-charts-wrapper"
import type { NebenkostenChartDatum } from "@/lib/types"
import { WIDGET_CLASS, WIDGET_GRID_CLASS, WIDGET_TALL_CLASS } from "./widget-grid"

const currencyFormatter = new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" })

export interface DashboardSummaryData {
  haeuserCount: number
  wohnungenCount: number
  mieterCount: number
  monatlicheEinnahmen: number
  jaehrlicheAusgaben: number
  offeneAufgabenCount: number
}

/**
 * Dashboard im neuen Layout: Kennzahlen und Schnellzugriffe (früher Summary-Karten) stehen in der Secondary Rail,
 * der Hauptbereich zeigt nur die Widgets. Die Daten holt die Server-Komponente in page.tsx.
 */
export function DashboardView({
  summary,
  nebenkostenData,
  nebenkostenYear,
}: {
  summary: DashboardSummaryData
  nebenkostenData: NebenkostenChartDatum[]
  nebenkostenYear: number
}) {
  return (
    <div className="flex min-h-full flex-col">
      <SecondaryRail title="Dashboard">
        <RailSection label="Kennzahlen">
          <RailStats>
            <RailStat
              label="Mieteinnahmen"
              value={currencyFormatter.format(summary.monatlicheEinnahmen)}
              icon={<Wallet />}
              unit="/ Monat"
              layout="stacked"
            />
            <RailStat
              label="Betriebskosten"
              value={currencyFormatter.format(summary.jaehrlicheAusgaben)}
              icon={<FileSpreadsheet />}
              unit="/ Jahr"
              layout="stacked"
            />
          </RailStats>
        </RailSection>

        <RailSection label="Schnellzugriff">
          <RailNavItem icon={Building2} label="Häuser" href="/haeuser" count={summary.haeuserCount} />
          <RailNavItem icon={Home} label="Wohnungen" href="/wohnungen" count={summary.wohnungenCount} />
          <RailNavItem icon={Users} label="Mieter" href="/mieter" count={summary.mieterCount} />
          <RailNavItem icon={CheckSquare} label="Offene Aufgaben" href="/todos" count={summary.offeneAufgabenCount} />
          <RailNavItem icon={Wallet} label="Finanzen" href="/finanzen" />
          <RailNavItem icon={FileSpreadsheet} label="Betriebskosten" href="/betriebskosten" />
        </RailSection>
      </SecondaryRail>

      <PageTopBar breadcrumbs={[{ label: "Dashboard" }]} />

      <div className={WIDGET_GRID_CLASS}>
        <div className={WIDGET_CLASS} data-tour="belegung">
          <OccupancyChart />
        </div>
        <div className={WIDGET_TALL_CLASS}>
          <TenantPaymentBento />
        </div>
        <div className={WIDGET_CLASS}>
          <RevenueExpensesChart />
        </div>
        <div className={WIDGET_CLASS}>
          <LastTransactionsContainer />
        </div>
        <div className={WIDGET_CLASS}>
          <NebenkostenChart nebenkostenData={nebenkostenData} year={nebenkostenYear} />
        </div>
      </div>
    </div>
  )
}
