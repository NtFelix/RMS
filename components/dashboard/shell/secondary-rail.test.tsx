import React, { useState } from 'react'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { PageTopBar, RailMeter, RailNavItem, RailSection, RailStat, RailStats, SecondaryRail, SecondaryRailHold, SecondaryRailProvider, useSecondaryRail } from '.'
import { ShellPageSkeleton } from './page-skeleton'
import { RAIL_STAT_STACKED_CLASS } from '@/components/dashboard/dashboard-layout-classes'

// Minimal stand-in for the shell: host element, drawer state
function Shell({ children }: { children: React.ReactNode }) {
  const { setHostNode, hasRail, drawerOpen } = useSecondaryRail()
  return (
    <div>
      <aside ref={setHostNode} data-testid="host" data-has-rail={hasRail} data-drawer-open={drawerOpen} />
      <main>{children}</main>
    </div>
  )
}

describe('SecondaryRail', () => {
  it('renders its children inline without a shell', () => {
    render(
      <SecondaryRail>
        <RailNavItem label="Alle" />
      </SecondaryRail>,
    )

    expect(screen.getByRole('button', { name: 'Alle' })).toBeInTheDocument()
  })

  it('shows the footer of the shell below the content of the rail', () => {
    render(
      <SecondaryRailProvider footer={<p>Status</p>}>
        <Shell>
          <SecondaryRail>
            <RailNavItem label="Alle" />
          </SecondaryRail>
        </Shell>
      </SecondaryRailProvider>,
    )
    const footer = screen.getByText('Status')

    expect(screen.getByTestId('host')).toContainElement(footer)
    // Outside of the scrolling area, so it stays visible
    expect(footer.previousElementSibling).toContainElement(screen.getByRole('button', { name: 'Alle' }))
  })

  it('portals into the host of the shell and registers a rail while mounted', () => {
    function Page() {
      const [show, setShow] = useState(true)
      return (
        <>
          <button onClick={() => setShow(false)}>weg</button>
          {show && (
            <SecondaryRail>
              <RailNavItem label="Alle" />
            </SecondaryRail>
          )}
        </>
      )
    }
    render(
      <SecondaryRailProvider>
        <Shell>
          <Page />
        </Shell>
      </SecondaryRailProvider>,
    )
    const host = screen.getByTestId('host')

    expect(host).toContainElement(screen.getByRole('button', { name: 'Alle' }))
    expect(host).toHaveAttribute('data-has-rail', 'true')

    fireEvent.click(screen.getByText('weg'))

    expect(screen.queryByRole('button', { name: 'Alle' })).not.toBeInTheDocument()
    expect(host).toHaveAttribute('data-has-rail', 'false')
  })
})

describe('SecondaryRailHold', () => {
  // Navigation stand-in: "rail" = page with a rail, "loading" = generic loading state of the route group,
  // "plain" = page without a rail. Each step swaps the content in one commit, like a route change.
  function Navigation() {
    const [step, setStep] = useState<'rail' | 'loading' | 'plain' | 'start'>('start')
    return (
      <>
        {(['start', 'rail', 'loading', 'plain'] as const).map((s) => (
          <button key={s} onClick={() => setStep(s)}>
            {s}
          </button>
        ))}
        {step === 'rail' && (
          <SecondaryRail>
            <RailNavItem label="Alle" />
          </SecondaryRail>
        )}
        {step === 'loading' && <SecondaryRailHold />}
      </>
    )
  }
  const renderNavigation = () =>
    render(
      <SecondaryRailProvider>
        <Shell>
          <Navigation />
        </Shell>
      </SecondaryRailProvider>,
    )
  const go = (step: string) => fireEvent.click(screen.getByRole('button', { name: step }))
  const hasRail = () => screen.getByTestId('host').getAttribute('data-has-rail')

  it('keeps a visible column while the next page is still loading, so it does not collapse and reopen', () => {
    renderNavigation()
    go('rail')
    expect(hasRail()).toBe('true')

    go('loading')
    expect(hasRail()).toBe('true')

    go('rail')
    expect(hasRail()).toBe('true')
  })

  it('hides the column together with a page without a rail', () => {
    renderNavigation()
    go('rail')
    go('loading')
    go('plain')
    expect(hasRail()).toBe('false')
  })

  it('does not open a column for the loading state when there was none before', () => {
    renderNavigation()
    go('plain')
    go('loading')
    expect(hasRail()).toBe('false')
  })
})

describe('ShellPageSkeleton', () => {
  it('brings its own rail and keeps the loading label for screen readers', () => {
    render(
      <SecondaryRailProvider>
        <Shell>
          <ShellPageSkeleton label="Häuser werden geladen" title="Häuser" rail={[{ label: 'Ansichten', items: 2 }]} />
        </Shell>
      </SecondaryRailProvider>,
    )

    expect(screen.getByRole('status', { name: 'Häuser werden geladen' })).toBeInTheDocument()
    expect(screen.getByTestId('host')).toHaveAttribute('data-has-rail', 'true')
    expect(screen.getByTestId('host')).toHaveTextContent('Häuser')
  })
})

describe('ShellPageSkeleton stats', () => {
  const renderStats = (stacked?: boolean) =>
    render(
      <SecondaryRailProvider>
        <Shell>
          <ShellPageSkeleton label="Seite wird geladen" title="Seite" rail={[{ label: 'Kennzahlen', stats: 2, stacked }]} />
        </Shell>
      </SecondaryRailProvider>,
    )

  it('uses the inline row geometry by default', () => {
    renderStats()

    const rows = (document.querySelector('.divide-y') as HTMLElement).children
    expect(rows).toHaveLength(2)
    expect(rows[0]).toHaveClass('items-center', 'gap-2', 'px-3', 'py-2.5')
  })

  it('uses the stacked row geometry of RailStat layout="stacked" for stacked sections', () => {
    renderStats(true)

    const rows = (document.querySelector('.divide-y') as HTMLElement).children
    expect(rows).toHaveLength(2)
    Array.from(rows).forEach((row) => {
      expect(row.className).toBe(RAIL_STAT_STACKED_CLASS)
      expect(row.children[0]).toHaveClass('h-4')
      expect(row.children[1]).toHaveClass('h-6')
    })
  })
})

describe('RailNavItem', () => {
  it('renders a button with aria-pressed, count and forwarded data attributes', () => {
    const onClick = jest.fn()
    render(<RailNavItem label="Offen" count={3} active onClick={onClick} data-testid="filter-open" />)
    const item = screen.getByTestId('filter-open')

    expect(item.tagName).toBe('BUTTON')
    expect(item).toHaveAttribute('type', 'button')
    expect(item).toHaveAttribute('aria-pressed', 'true')
    expect(item).toHaveClass('font-medium')
    expect(item).toHaveTextContent('3')

    fireEvent.click(item)
    expect(onClick).toHaveBeenCalledTimes(1)
  })

  it('renders a link with aria-current when it has an href', () => {
    render(<RailNavItem label="Häuser" href="/haeuser" active data-testid="link" />)
    const item = screen.getByTestId('link')

    expect(item.tagName).toBe('A')
    expect(item).toHaveAttribute('href', '/haeuser')
    expect(item).toHaveAttribute('aria-current', 'page')
    expect(item).not.toHaveAttribute('aria-pressed')
  })

  it('does not set the active attributes on an inactive item', () => {
    render(<RailNavItem label="Alle" href="/x" />)

    expect(screen.getByRole('link', { name: 'Alle' })).not.toHaveAttribute('aria-current')
  })
})

describe('RailSection and RailStats', () => {
  it('shows label and action of a section', () => {
    render(
      <RailSection label="Angepinnt" action={<button>neu</button>}>
        <span>Inhalt</span>
      </RailSection>,
    )

    expect(screen.getByText('Angepinnt')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'neu' })).toBeInTheDocument()
    expect(screen.getByText('Inhalt')).toBeInTheDocument()
  })

  it('shows label, value and hint of a stat', () => {
    render(
      <RailStats>
        <RailStat label="Häuser" value={12} hint="3 neu" />
      </RailStats>,
    )

    expect(screen.getByText('Häuser')).toBeInTheDocument()
    expect(screen.getByText('12')).toHaveClass('tabular-nums')
    expect(screen.getByText('3 neu')).toBeInTheDocument()
  })

  it('stacked: Titel in der ersten, Wert mit Einheit in der zweiten Zeile, kein Hint', () => {
    render(
      <RailStats>
        <RailStat layout="stacked" label="Betriebskosten" value="4.660,00 €" unit="/ Jahr" hint="wird ignoriert" />
      </RailStats>,
    )

    const row = screen.getByText('Betriebskosten').closest('div.flex-col')!
    expect(row.children).toHaveLength(2)
    expect(row.children[0]).toHaveTextContent('Betriebskosten')
    expect(row.children[1]).toHaveTextContent('4.660,00 €/ Jahr')
    expect(screen.getByText('4.660,00 €')).toHaveClass('tabular-nums', 'text-base')
    expect(screen.getByText('/ Jahr')).toHaveClass('text-muted-foreground')
    expect(screen.queryByText('wird ignoriert')).not.toBeInTheDocument()
  })
})

describe('PageTopBar', () => {
  const breadcrumbs = [{ label: 'Objekte', href: '/objekte' }, { label: 'Häuser' }]

  it('renders the breadcrumb with the last entry as current page and the slots', () => {
    render(<PageTopBar breadcrumbs={breadcrumbs} tools={<input aria-label="Suche" />} actions={<button>Neu</button>} />)

    expect(screen.getByRole('link', { name: 'Objekte' })).toHaveAttribute('href', '/objekte')
    expect(screen.getByText('Häuser')).toHaveAttribute('aria-current', 'page')
    expect(screen.getByLabelText('Suche')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Neu' })).toBeInTheDocument()
  })

  it('shows no rail toggle without a rail', () => {
    render(
      <SecondaryRailProvider>
        <PageTopBar breadcrumbs={breadcrumbs} />
      </SecondaryRailProvider>,
    )

    expect(screen.queryByRole('button', { name: 'Navigation öffnen' })).not.toBeInTheDocument()
  })

  it('shows a toggle that is hidden from lg on and opens the drawer when a rail exists', () => {
    render(
      <SecondaryRailProvider>
        <Shell>
          <SecondaryRail>
            <RailNavItem label="Alle" />
          </SecondaryRail>
          <PageTopBar breadcrumbs={breadcrumbs} />
        </Shell>
      </SecondaryRailProvider>,
    )
    const toggle = screen.getByRole('button', { name: 'Navigation öffnen' })

    expect(toggle).toHaveClass('lg:hidden')
    expect(toggle).toHaveAttribute('aria-expanded', 'false')

    fireEvent.click(toggle)

    expect(screen.getByTestId('host')).toHaveAttribute('data-drawer-open', 'true')
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
  })
})

describe('RailMeter', () => {
  it('exposes the share as a meter with rounded percentage', () => {
    render(<RailMeter label="Belegung" value={5 / 14} />)

    const meter = screen.getByRole('meter', { name: 'Belegung' })
    expect(meter).toHaveAttribute('aria-valuenow', '36')
    expect(meter).toHaveTextContent('36 %')
  })

  it('clamps values outside 0 to 1', () => {
    render(<RailMeter label="Belegung" value={1.4} />)

    expect(screen.getByRole('meter')).toHaveAttribute('aria-valuenow', '100')
  })
})

describe('narrow rail contexts', () => {
  it('does not re-render rail entries when the drawer opens or closes', () => {
    // The icon renders with its entry: its render count is the entry's
    const renders = jest.fn()
    function CountingIcon() {
      renders()
      return null
    }
    let toggle: (open: boolean) => void = () => {}
    function DrawerSwitch() {
      toggle = useSecondaryRail().setDrawerOpen
      return null
    }
    // The page renders its rail once; only the shell state changes afterwards
    const rail = (
      <SecondaryRail title="Häuser">
        <RailNavItem icon={CountingIcon} label="Alle" />
      </SecondaryRail>
    )
    render(
      <SecondaryRailProvider>
        <Shell>
          <DrawerSwitch />
          {rail}
        </Shell>
      </SecondaryRailProvider>,
    )
    const before = renders.mock.calls.length
    expect(before).toBeGreaterThan(0)

    act(() => toggle(true))
    expect(screen.getByTestId('host')).toHaveAttribute('data-drawer-open', 'true')
    act(() => toggle(false))

    expect(renders.mock.calls.length).toBe(before)
  })

  it('still closes the drawer from a rail entry', () => {
    let toggle: (open: boolean) => void = () => {}
    function DrawerSwitch() {
      toggle = useSecondaryRail().setDrawerOpen
      return null
    }
    render(
      <SecondaryRailProvider>
        <Shell>
          <DrawerSwitch />
          <SecondaryRail>
            <RailNavItem label="Alle" />
          </SecondaryRail>
        </Shell>
      </SecondaryRailProvider>,
    )
    act(() => toggle(true))
    fireEvent.click(screen.getByRole('button', { name: 'Alle' }))
    expect(screen.getByTestId('host')).toHaveAttribute('data-drawer-open', 'false')
  })
})
