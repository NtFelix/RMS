import { render, screen, within } from '@testing-library/react'
import { DashboardView } from './dashboard-view'
import { DashboardSkeleton } from './skeleton'
import DashboardLoading from './loading'

// Die Widgets laden ihre Daten selbst (Supabase, Hooks) und sind hier nicht Gegenstand des Tests.
jest.mock('@/components/tenants/tenant-payment-bento', () => ({
  TenantPaymentBento: () => <div data-testid="widget-mietzahlungen" />,
}))
jest.mock('@/components/finance/last-transactions-container', () => ({
  LastTransactionsContainer: () => <div data-testid="widget-transaktionen" />,
}))
jest.mock('@/components/dashboard/dashboard-charts-wrapper', () => ({
  OccupancyChart: () => <div data-testid="widget-belegung" />,
  RevenueExpensesChart: () => <div data-testid="widget-einnahmen-ausgaben" />,
  NebenkostenChart: () => <div data-testid="widget-nebenkosten" />,
}))
jest.mock('@/components/dashboard/shell/secondary-rail-context', () => ({
  useSecondaryRail: () => ({ hasRail: false, drawerOpen: false, setDrawerOpen: jest.fn() }),
  useOptionalSecondaryRail: () => null,
}))

// Synthetische Kennzahlen
const summary = {
  haeuserCount: 4,
  wohnungenCount: 12,
  mieterCount: 9,
  monatlicheEinnahmen: 5400,
  jaehrlicheAusgaben: 18250.5,
  offeneAufgabenCount: 3,
}

describe('DashboardView', () => {
  it('zeigt Kennzahlen und Schnellzugriffe in der Rail statt als Karten im Hauptbereich', () => {
    render(<DashboardView summary={summary} nebenkostenData={[]} nebenkostenYear={2025} />)

    expect(screen.getByRole('heading', { name: 'Dashboard' })).toBeInTheDocument()
    expect(screen.getByText(/5\.400,00/)).toBeInTheDocument()
    expect(screen.getByText(/18\.250,50/)).toBeInTheDocument()

    const haeuser = screen.getByRole('link', { name: /Häuser/ })
    expect(haeuser).toHaveAttribute('href', '/haeuser')
    expect(within(haeuser).getByText('4')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Wohnungen/ })).toHaveAttribute('href', '/wohnungen')
    expect(screen.getByRole('link', { name: /Mieter/ })).toHaveAttribute('href', '/mieter')
    expect(screen.getByRole('link', { name: /Offene Aufgaben/ })).toHaveAttribute('href', '/todos')
    expect(screen.getByRole('link', { name: 'Finanzen' })).toHaveAttribute('href', '/finanzen')
    expect(screen.getByRole('link', { name: 'Betriebskosten' })).toHaveAttribute('href', '/betriebskosten')
  })

  it('rendert alle Widgets', () => {
    render(<DashboardView summary={summary} nebenkostenData={[]} nebenkostenYear={2025} />)

    for (const id of ['belegung', 'mietzahlungen', 'einnahmen-ausgaben', 'transaktionen', 'nebenkosten']) {
      expect(screen.getByTestId(`widget-${id}`)).toBeInTheDocument()
    }
  })
})

describe('DashboardSkeleton', () => {
  it('meldet sich als Ladezustand an und loading.tsx nutzt dasselbe Skeleton wie der Suspense-Fallback', () => {
    render(<DashboardSkeleton />)

    expect(screen.getByRole('status', { name: 'Dashboard wird geladen' })).toHaveAttribute('aria-busy', 'true')
    expect(DashboardLoading).toBe(DashboardSkeleton)
  })
})
