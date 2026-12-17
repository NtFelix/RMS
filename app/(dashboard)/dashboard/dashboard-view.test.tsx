import { render, screen, within } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import { DashboardView } from './dashboard-view'
import { DashboardSkeleton } from './skeleton'
import DashboardLoading from './loading'
import { WIDGET_CLASS, WIDGET_IDS, WIDGET_TALL_CLASS } from './widget-grid'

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
// Ohne Shell rendert die Rail ihre Inhalte an Ort und Stelle (kein Portal): so sind Kennzahlen und Einträge prüfbar
jest.mock('@/components/dashboard/shell/secondary-rail-context', () => ({
  useSecondaryRailHost: () => null,
  useSecondaryRailActions: () => null,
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

describe('Skeleton und Ansicht haben dieselbe Geometrie (kein Layout-Sprung beim Laden)', () => {
  const classes = (el: Element) => el.className.split(/\s+/).filter(Boolean).sort().join(' ')

  it('Widget-Raster: gleiche Klassen am Raster und an jeder Zelle, in gleicher Reihenfolge', () => {
    const view = render(<DashboardView summary={summary} nebenkostenData={[]} nebenkostenYear={2025} />)
    const viewGrid = view.container.querySelector('[class*="auto-rows"]')!
    const viewCells = Array.from(viewGrid.children).map(classes)
    view.unmount()

    const skeleton = render(<DashboardSkeleton />)
    const skeletonGrid = skeleton.container.querySelector('[class*="auto-rows"]')!

    expect(classes(skeletonGrid)).toBe(classes(viewGrid))
    expect(Array.from(skeletonGrid.children).map(classes)).toEqual(viewCells)
    // Mietzahlungen (zweites Widget) ist ab lg zwei Zeilen hoch
    expect(viewCells).toHaveLength(WIDGET_IDS.length)
    expect(viewCells[1]).toBe(classes(Object.assign(document.createElement('div'), { className: WIDGET_TALL_CLASS })))
    expect(viewCells[0]).toBe(classes(Object.assign(document.createElement('div'), { className: WIDGET_CLASS })))
  })

  it('Kennzahlen: Zeilen des Skeletons haben dieselben Abstände und Zeilenhöhen wie RailStat stacked', () => {
    const view = render(<DashboardView summary={summary} nebenkostenData={[]} nebenkostenYear={2025} />)
    const realRow = screen.getByText('Mieteinnahmen').closest('div.flex-col')!
    const realTitleRow = realRow.children[0]
    const realValueRow = realRow.children[1]
    const realValue = realRow.querySelector('span.font-semibold')!
    view.unmount()

    const { container } = render(<DashboardSkeleton />)
    const rows = container.querySelectorAll('.divide-y > div')
    expect(rows).toHaveLength(2)
    rows.forEach((row) => {
      // Äußere Zeile: gleiche Klassen (Abstand 4 px, Padding), Titelzeile 16 px, Wertzeile 24 px (text-base)
      expect(classes(row)).toBe(classes(realRow))
      expect(row.children[0]).toHaveClass('h-4')
      expect(row.children[1]).toHaveClass('h-6')
    })
    expect(realTitleRow).toHaveClass('h-4')
    expect(realValueRow).toHaveClass('h-6')
    expect(realValue).toHaveClass('text-base')
  })

  it('Kennzahlen: Einheit steht neben dem Wert, ohne Hint-Zeile', () => {
    render(<DashboardView summary={summary} nebenkostenData={[]} nebenkostenYear={2025} />)
    expect(screen.getByText('/ Monat')).toBeInTheDocument()
    expect(screen.getByText('/ Jahr')).toBeInTheDocument()
    expect(screen.queryByText('Monatliche Mieteinnahmen')).not.toBeInTheDocument()
    expect(screen.queryByText('Jährliche Ausgaben')).not.toBeInTheDocument()
  })

  it('Schnellzugriff: so viele 32-px-Zeilen wie die Rail-Einträge', () => {
    const view = render(<DashboardView summary={summary} nebenkostenData={[]} nebenkostenYear={2025} />)
    const realItems = screen.getAllByRole('link').filter((a) => a.className.includes('h-8'))
    view.unmount()

    render(<DashboardSkeleton />)
    const section = screen.getByRole('heading', { name: 'Schnellzugriff' }).closest('section')!
    const rows = Array.from(section.children).slice(1)
    expect(rows).toHaveLength(realItems.length)
    rows.forEach((row) => expect(row).toHaveClass('h-8'))
  })
})

describe('DashboardView auf dem Server', () => {
  it('rendert das Widget-Raster mit allen Widgets ohne mounted-Gate in den Server-HTML', () => {
    const html = renderToString(<DashboardView summary={summary} nebenkostenData={[]} nebenkostenYear={2025} />)

    for (const id of ['belegung', 'mietzahlungen', 'einnahmen-ausgaben', 'transaktionen', 'nebenkosten']) {
      expect(html).toContain(`data-testid="widget-${id}"`)
    }
    expect(html).toContain('lg:row-span-2')
    expect(html).toContain('auto-rows-[320px]')
  })
})
