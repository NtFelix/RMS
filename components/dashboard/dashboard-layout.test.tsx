import React from 'react'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import { usePathname } from 'next/navigation'
import { DashboardLayout } from './dashboard-layout'
import { PageTopBar, RailNavItem, SecondaryRail } from './shell'
import type { SidebarUserData } from '@/lib/server/user-data'
import { useAIChatStore } from '@/hooks/use-ai-chat-store'
import { RAIL_COLUMN_CLASS } from './shell/rail-routes'

jest.mock('next/navigation', () => ({ usePathname: jest.fn() }))
jest.mock('next/dynamic', () => () => () => null)
jest.mock('@/components/dashboard/shell/primary-rail', () => ({
  PrimaryRail: () => <nav aria-label="Hauptnavigation" />,
}))
jest.mock('@/components/dashboard/sidebar-shared', () => ({
  useSidebarOrganisations: () => ({ organisations: [], currentOrgId: null }),
  useOrganisationSwitch: () => ({ switchOrganisation: jest.fn(), isSwitching: false }),
  OrganisationMenuItems: () => null,
}))
jest.mock('@/components/tasks/task-dnd-provider', () => ({
  TaskDndProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}))

const mockUsePathname = usePathname as jest.MockedFunction<typeof usePathname>
const sidebarData = {} as SidebarUserData

function PageWithRail() {
  return (
    <>
      <SecondaryRail>
        <RailNavItem label="Alle Häuser" />
      </SecondaryRail>
      <PageTopBar breadcrumbs={[{ label: 'Objekte' }, { label: 'Häuser' }]} />
      <p>Tabelle</p>
    </>
  )
}

describe('DashboardLayout', () => {
  beforeEach(() => {
    mockUsePathname.mockReturnValue('/haeuser')
  })

  it('renders the real shell and the page on the server, not the skeleton (no mounted gate)', () => {
    const html = renderToString(
      <DashboardLayout sidebarData={sidebarData}>
        <p>Seiteninhalt</p>
      </DashboardLayout>,
    )
    expect(html).toContain('aria-label="Hauptnavigation"')
    expect(html).toMatch(/<main[^>]*>.*Seiteninhalt.*<\/main>/s)
    expect(html).not.toContain('Wird geladen')
    // Rail route: the column is in the server HTML already
    expect(html).toMatch(/<aside[^>]*id="secondary-rail"[^>]*class="[^"]*\bflex\b/)
  })

  it('puts a notice above the container, outside the scroll area', () => {
    render(
      <DashboardLayout sidebarData={sidebarData} hinweis={<p>Hinweis</p>}>
        <p>Seiteninhalt</p>
      </DashboardLayout>,
    )
    expect(screen.getByRole('main')).not.toContainElement(screen.getByText('Hinweis'))
    expect(screen.getByText('Hinweis').parentElement).toHaveClass('flex', 'flex-col')
  })

  it('shifts the content for the AI chat in push mode on the client, while the server renders no margin', () => {
    useAIChatStore.setState({ isOpen: true, displayMode: 'push' })
    try {
      const ui = (
        <DashboardLayout sidebarData={sidebarData}>
          <p>Seiteninhalt</p>
        </DashboardLayout>
      )
      expect(renderToString(ui)).not.toContain('md:mr-[450px]')
      const { container } = render(ui)
      expect(container.innerHTML).toContain('md:mr-[450px]')
    } finally {
      useAIChatStore.setState({ isOpen: false, displayMode: 'overlay' })
    }
  })

  it('renders pages without the new primitives in the main area, with no secondary rail column', () => {
    // Eine Route ohne Rail (bleibt es auch, wenn weitere Seiten in das neue Layout wechseln)
    mockUsePathname.mockReturnValue('/suche')
    render(
      <DashboardLayout sidebarData={sidebarData}>
        <p>Alte Seite</p>
      </DashboardLayout>,
    )
    const rail = screen.getByLabelText('Kontextnavigation', { selector: 'aside' })

    expect(screen.getByRole('main')).toContainElement(screen.getByText('Alte Seite'))
    expect(rail).toHaveClass('hidden')
    expect(rail).toBeEmptyDOMElement()
    expect(screen.getByRole('navigation', { name: 'Hauptnavigation' })).toBeInTheDocument()
  })

  it('shows the secondary rail column and its content when the page renders a SecondaryRail', () => {
    render(
      <DashboardLayout sidebarData={sidebarData}>
        <PageWithRail />
      </DashboardLayout>,
    )
    const rail = screen.getByLabelText('Kontextnavigation', { selector: 'aside' })

    expect(rail).not.toHaveClass('hidden')
    expect(rail).toContainElement(screen.getByRole('button', { name: 'Alle Häuser' }))
    expect(rail).toContainElement(screen.getByRole('button', { name: 'Organisation wechseln' }))
    expect(screen.getByRole('main')).toContainElement(screen.getByText('Tabelle'))
  })

  it.each(['/haeuser', '/betriebskosten', '/finanzen', '/wohnungen', '/mieter', '/mails', '/dateien', '/kontakte', '/dashboard'])('reserves the rail column on %s before the page has registered its rail', (path) => {
    // e.g. the first render after hydration or a loading state without SecondaryRail: the column is already there
    mockUsePathname.mockReturnValue(path)
    render(
      <DashboardLayout sidebarData={sidebarData}>
        <p>Lädt</p>
      </DashboardLayout>,
    )
    const rail = screen.getByLabelText('Kontextnavigation', { selector: 'aside' })

    expect(rail).toHaveClass('flex', 'lg:w-[248px]', 'lg:shrink-0')
    expect(rail).not.toHaveClass('hidden')
  })

  it('uses the classes of the reserved column for the host (skeleton and shell stay in step)', () => {
    render(
      <DashboardLayout sidebarData={sidebarData}>
        <PageWithRail />
      </DashboardLayout>,
    )
    const rail = screen.getByLabelText('Kontextnavigation', { selector: 'aside' })

    expect(rail).toHaveClass(...RAIL_COLUMN_CLASS.split(' '))
  })

  it('opens the rail as a drawer from the top bar and closes it on backdrop click, Escape and route change', () => {
    const { rerender } = render(
      <DashboardLayout sidebarData={sidebarData}>
        <PageWithRail />
      </DashboardLayout>,
    )
    const rail = screen.getByLabelText('Kontextnavigation', { selector: 'aside' })
    const open = () => fireEvent.click(screen.getByRole('button', { name: 'Navigation öffnen' }))

    expect(rail).toHaveClass('max-lg:invisible')

    open()
    expect(rail).toHaveClass('max-lg:translate-x-0')
    fireEvent.click(screen.getByRole('button', { name: 'Navigation schließen' }))
    expect(rail).toHaveClass('max-lg:invisible')

    open()
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(rail).toHaveClass('max-lg:invisible')

    open()
    mockUsePathname.mockReturnValue('/suche')
    act(() => {
      rerender(
        <DashboardLayout sidebarData={sidebarData}>
          <PageWithRail />
        </DashboardLayout>,
      )
    })
    expect(rail).toHaveClass('max-lg:invisible')
    expect(screen.queryByRole('button', { name: 'Navigation schließen' })).not.toBeInTheDocument()
  })
  describe('drawer below lg', () => {
    // Viewport under lg (drawer); setNarrow(false) crosses lg like a rotation or a window resize
    const setupMatchMedia = window.matchMedia
    let narrow = true
    const listeners = new Set<() => void>()
    const setNarrow = (value: boolean) => {
      narrow = value
      act(() => listeners.forEach((listener) => listener()))
    }

    beforeEach(() => {
      narrow = true
      listeners.clear()
      window.matchMedia = ((query: string) => ({
        ...setupMatchMedia(query),
        matches: query === '(max-width: 1023.98px)' ? narrow : setupMatchMedia(query).matches,
        addEventListener: (_: string, listener: () => void) => listeners.add(listener),
        removeEventListener: (_: string, listener: () => void) => listeners.delete(listener),
      })) as unknown as typeof window.matchMedia
    })
    afterEach(() => {
      window.matchMedia = setupMatchMedia
    })

    const renderOpenDrawer = () => {
      render(
        <DashboardLayout sidebarData={sidebarData}>
          <PageWithRail />
        </DashboardLayout>,
      )
      fireEvent.click(screen.getByRole('button', { name: 'Navigation öffnen' }))
      return screen.getByLabelText('Kontextnavigation', { selector: 'aside' })
    }

    it('makes the covered page inert while the drawer is open, so Tab cannot leave the drawer', () => {
      renderOpenDrawer()
      const main = screen.getByRole('main')
      expect(main).toHaveAttribute('inert')

      fireEvent.click(screen.getByRole('button', { name: 'Navigation schließen' }))
      expect(main).not.toHaveAttribute('inert')
    })

    it('leaves the drawer open when Escape only closed a menu inside it (Radix calls preventDefault)', () => {
      const rail = renderOpenDrawer()
      const escape = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
      escape.preventDefault()
      act(() => {
        document.dispatchEvent(escape)
      })
      expect(rail).toHaveClass('max-lg:translate-x-0')
    })

    it('closes the drawer when the viewport grows to lg, so it does not reappear open later', () => {
      const rail = renderOpenDrawer()
      setNarrow(false)
      expect(rail).toHaveClass('max-lg:invisible')
      expect(screen.getByRole('main')).not.toHaveAttribute('inert')
    })
  })
})
