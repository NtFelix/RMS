import React from 'react'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { usePathname } from 'next/navigation'
import { DashboardLayout } from './dashboard-layout'
import { PageTopBar, RailNavItem, SecondaryRail } from './shell'
import type { SidebarUserData } from '@/lib/server/user-data'
import { useAIChatStore } from '@/hooks/use-ai-chat-store'

const mockRenderCounts = { primaryRail: 0, orgSwitch: 0 }
// Stabile Referenz wie beim echten Hook (State); ein neues [] pro Aufruf würde die useMemo-Abhängigkeit ändern
const mockOrganisations: never[] = []

jest.mock('next/navigation', () => ({ usePathname: jest.fn() }))
jest.mock('next/dynamic', () => () => () => null)
jest.mock('@/components/dashboard/shell/primary-rail', () => ({
  PrimaryRail: () => {
    mockRenderCounts.primaryRail += 1
    return <nav aria-label="Hauptnavigation" />
  },
}))
jest.mock('@/components/dashboard/shell/organisation-switch', () => ({
  OrganisationSwitch: () => {
    mockRenderCounts.orgSwitch += 1
    return <button type="button">Organisation wechseln</button>
  },
}))
jest.mock('@/components/dashboard/sidebar-shared', () => ({
  useSidebarOrganisations: () => ({ organisations: mockOrganisations, currentOrgId: null }),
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
    mockRenderCounts.primaryRail = 0
    mockRenderCounts.orgSwitch = 0
  })

  it('renders pages without the new primitives in the main area, with no secondary rail column', () => {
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
    mockUsePathname.mockReturnValue('/wohnungen')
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

  describe('Drawer-Übergang', () => {
    const TRANSITION = 'max-lg:transition-[translate,visibility]'

    beforeEach(() => jest.useFakeTimers())
    afterEach(() => jest.useRealTimers())

    it('hat im Ruhezustand keinen Übergang (kein Aufblitzen von visibility beim Überschreiten von lg)', () => {
      render(
        <DashboardLayout sidebarData={sidebarData}>
          <PageWithRail />
        </DashboardLayout>,
      )
      const rail = screen.getByLabelText('Kontextnavigation', { selector: 'aside' })

      expect(rail.className).not.toContain('max-lg:transition')
      expect(rail).toHaveClass('max-lg:invisible')
    })

    it('animiert nur nach dem Umschalten, auf der Property translate, und schaltet den Übergang danach wieder ab', () => {
      render(
        <DashboardLayout sidebarData={sidebarData}>
          <PageWithRail />
        </DashboardLayout>,
      )
      const rail = screen.getByLabelText('Kontextnavigation', { selector: 'aside' })

      fireEvent.click(screen.getByRole('button', { name: 'Navigation öffnen' }))
      expect(rail).toHaveClass(TRANSITION, 'max-lg:duration-200', 'max-lg:translate-x-0')
      expect(rail.className).not.toContain('max-lg:transition-[transform')

      act(() => {
        jest.advanceTimersByTime(300)
      })
      expect(rail.className).not.toContain('max-lg:transition')
      expect(rail).toHaveClass('max-lg:translate-x-0')

      fireEvent.click(screen.getByRole('button', { name: 'Navigation schließen' }))
      expect(rail).toHaveClass(TRANSITION, 'max-lg:invisible', 'max-lg:-translate-x-full')
      act(() => {
        jest.advanceTimersByTime(300)
      })
      expect(rail.className).not.toContain('max-lg:transition')
    })
  })

  describe('Re-Renders', () => {
    it('rendert nicht neu, wenn sich im AI-Chat-Store nur nicht relevante Felder ändern', () => {
      render(
        <DashboardLayout sidebarData={sidebarData}>
          <p>Seite</p>
        </DashboardLayout>,
      )
      const before = mockRenderCounts.primaryRail

      act(() => useAIChatStore.getState().toggleTool('get_houses'))
      act(() => useAIChatStore.getState().setDisplayMode('push'))
      expect(mockRenderCounts.primaryRail).toBe(before)

      // Das Öffnen im Push-Modus ändert dagegen das Layout (Rand rechts)
      act(() => useAIChatStore.getState().setIsOpen(true))
      expect(mockRenderCounts.primaryRail).toBeGreaterThan(before)
      act(() => {
        useAIChatStore.getState().setIsOpen(false)
        useAIChatStore.getState().setDisplayMode('overlay')
        // Werkzeug-Auswahl zurücksetzen, damit der Store-Zustand nicht in andere Tests ausläuft
        useAIChatStore.getState().toggleTool('get_houses')
      })
    })

    it('rendert den Organisations-Switch bei Layout-Renders mit gleichen Daten nicht neu', () => {
      const { rerender } = render(
        <DashboardLayout sidebarData={sidebarData}>
          <PageWithRail />
        </DashboardLayout>,
      )
      const before = mockRenderCounts.orgSwitch
      expect(before).toBeGreaterThan(0)

      rerender(
        <DashboardLayout sidebarData={sidebarData}>
          <PageWithRail />
        </DashboardLayout>,
      )
      expect(mockRenderCounts.orgSwitch).toBe(before)
    })
  })
})
