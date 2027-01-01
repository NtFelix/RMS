import { act, fireEvent, render, screen } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import { hydrateRoot } from 'react-dom/client'
import { usePathname } from 'next/navigation'
import { PrimaryRail } from './primary-rail'
import { DASHBOARD_MAIN_CLASS, DASHBOARD_ROOT_CLASS } from '../dashboard-layout-classes'
import { SidebarUserData } from '@/lib/server/user-data'
import { useRailLabelsStore } from '@/hooks/use-rail-labels-store'

jest.mock('next/navigation', () => ({
  usePathname: jest.fn(),
}))

jest.mock('@/components/common/user-settings', () => ({
  UserSettings: () => <div data-testid="user-settings">User Settings</div>,
}))

jest.mock('posthog-js/react', () => ({
  useFeatureFlagEnabled: jest.fn().mockReturnValue(true),
}))

jest.mock('@/app/organisation-actions', () => ({
  getMyOrganisationsAction: jest.fn(() => Promise.resolve({ success: true, data: [], currentOrgId: null })),
  switchOrganisationAction: jest.fn(),
}))

const mockSetCommandMenuOpen = jest.fn()
jest.mock('@/hooks/use-command-menu', () => ({
  useCommandMenu: () => ({ setOpen: mockSetCommandMenuOpen }),
}))

jest.mock('@/hooks/use-toast', () => ({
  useToast: () => ({ toast: jest.fn() }),
}))

const mockUsePathname = usePathname as jest.MockedFunction<typeof usePathname>

const sidebarData: SidebarUserData = {
  user: null,
  userName: 'Test User',
  userEmail: 'test@example.com',
  userInitials: 'TU',
  apartmentCount: 5,
  apartmentLimit: 10,
  hasOrganisationPermission: true,
  isOrganisationHidden: false,
  modulePermissions: null,
}

describe('PrimaryRail', () => {
  beforeEach(() => {
    mockUsePathname.mockReturnValue('/dashboard')
    sessionStorage.clear()
    useRailLabelsStore.setState({ showLabels: false })
  })

  afterEach(() => {
    jest.clearAllMocks()
  })

  it('renders all navigation entries as one list, without groups', () => {
    const { container } = render(<PrimaryRail sidebarData={sidebarData} />)

    const hrefs = Array.from(container.querySelectorAll('nav a')).map((a) => a.getAttribute('href'))
    expect(hrefs).toEqual([
      '/dashboard', '/suche', '/organisation',
      '/objekte', '/mieter', '/kontakte',
      '/finanzen', '/betriebskosten',
      '/todos', '/dateien', '/mails', '/agenten',
    ])
    expect(screen.queryAllByRole('group')).toHaveLength(0)
    expect(screen.queryAllByRole('separator')).toHaveLength(0)
    // Kurze Rail-Beschriftung als zugänglicher Name (auch ohne sichtbare Beschriftung), der volle Titel im Tooltip
    const betriebskosten = screen.getByRole('link', { name: 'Abrechnung' })
    expect(betriebskosten).toHaveAttribute('href', '/betriebskosten')
    expect(betriebskosten).toHaveAttribute('title', 'Betriebskosten')
  })

  it('shows only the icons by default, the label stays for screen readers', () => {
    render(<PrimaryRail sidebarData={sidebarData} />)

    const label = screen.getByRole('link', { name: 'Abrechnung' }).querySelector('span:not([data-slot])')
    expect(label).toHaveClass('sr-only')
  })

  it('shapes the logo like the navigation tiles: transparent at rest, the tile hover tone on hover', () => {
    const logo = () => screen.getByRole('link', { name: 'Mietevo, zum Dashboard' })
    const { unmount } = render(<PrimaryRail sidebarData={sidebarData} />)
    expect(logo()).toHaveClass('rounded-[10px]', 'size-11', 'hover:bg-foreground/[0.07]')
    expect(Array.from(logo().classList).filter((c) => c.startsWith('bg-'))).toEqual([])
    // The logo itself is a rounded square like the tiles, not a circle (rounded-lg is 16px in this theme)
    expect(logo().firstElementChild).toHaveClass('rounded-[6px]')
    expect(logo().firstElementChild).not.toHaveClass('rounded-lg')
    unmount()

    useRailLabelsStore.setState({ showLabels: true })
    render(<PrimaryRail sidebarData={sidebarData} />)
    expect(logo()).toHaveClass('size-10')
  })

  it('makes the tiles and icons larger without labels, and keeps them smaller with labels', () => {
    const tileOf = () => screen.getByRole('link', { name: 'Abrechnung' }).querySelector('[data-slot="rail-tile"]')
    const { unmount } = render(<PrimaryRail sidebarData={sidebarData} />)
    expect(tileOf()).toHaveClass('size-11')
    expect(tileOf()?.querySelector('svg')).toHaveClass('size-[22px]')
    unmount()

    useRailLabelsStore.setState({ showLabels: true })
    render(<PrimaryRail sidebarData={sidebarData} />)
    expect(tileOf()).toHaveClass('size-10')
    expect(tileOf()).not.toHaveClass('size-11')
    expect(tileOf()?.querySelector('svg')).toHaveClass('size-5')
  })

  it('shows the label under each icon when the user turns it on', () => {
    useRailLabelsStore.setState({ showLabels: true })
    render(<PrimaryRail sidebarData={sidebarData} />)

    const label = screen.getByRole('link', { name: 'Abrechnung' }).querySelector('span:not([data-slot])')
    expect(label).not.toHaveClass('sr-only')
    expect(label).toHaveClass('text-[10px]')
  })

  it('keeps the ids the onboarding tour looks for', () => {
    const { container } = render(<PrimaryRail sidebarData={sidebarData} />)

    expect(container.querySelector('#sidebar-nav-dashboard')).toHaveAttribute('href', '/dashboard')
    expect(container.querySelector('#sidebar-nav-objekte')).toHaveAttribute('href', '/objekte')
  })

  it('has no own entry for apartments: the houses entry covers /wohnungen and stays active there', () => {
    mockUsePathname.mockReturnValue('/wohnungen')
    const { container } = render(<PrimaryRail sidebarData={sidebarData} />)

    expect(container.querySelector('a[href="/wohnungen"]')).toBeNull()
    expect(container.querySelector('a[href="/objekte"]')).toHaveAttribute('aria-current', 'page')
  })

  it('leads to /wohnungen when only the apartments module is granted', () => {
    const { container } = render(
      <PrimaryRail sidebarData={{ ...sidebarData, modulePermissions: new Set(['wohnungen', 'mieter']) }} />,
    )

    expect(container.querySelector('a[href="/objekte"]')).toBeNull()
    expect(screen.getByRole('link', { name: 'Objekte' })).toHaveAttribute('href', '/wohnungen')
  })

  it('marks only the current route as active, with the primary pill', () => {
    mockUsePathname.mockReturnValue('/haeuser')
    const { container } = render(<PrimaryRail sidebarData={sidebarData} />)
    const haeuser = container.querySelector('a[href="/objekte"]') as HTMLElement
    const mieter = container.querySelector('a[href="/mieter"]') as HTMLElement

    expect(haeuser).toHaveAttribute('aria-current', 'page')
    expect(haeuser).toHaveAttribute('data-active', 'true')
    // Die Farbe sitzt auf der Kachel um das Icon, nicht auf dem ganzen Eintrag
    const tile = (link: HTMLElement) => link.querySelector('[data-slot="rail-tile"]')
    expect(tile(haeuser)).toHaveClass('bg-primary/10', 'text-primary')
    expect(mieter).not.toHaveAttribute('aria-current')
    expect(mieter).toHaveAttribute('data-active', 'false')
    expect(tile(mieter)).not.toHaveClass('bg-primary/10')
  })

  it('also highlights an entry for its sub routes', () => {
    mockUsePathname.mockReturnValue('/haeuser/abc')
    const { container } = render(<PrimaryRail sidebarData={sidebarData} />)

    expect(container.querySelector('a[href="/objekte"]')).toHaveAttribute('aria-current', 'page')
  })

  it('hides entries without module permission', () => {
    const { container } = render(
      <PrimaryRail
        sidebarData={{ ...sidebarData, isOrganisationHidden: true, modulePermissions: new Set(['haeuser']) }}
      />,
    )

    const hrefs = Array.from(container.querySelectorAll('nav a')).map((a) => a.getAttribute('href'))
    // E-Mails has no module and stays
    expect(hrefs).toEqual(['/dashboard', '/suche', '/objekte', '/mails'])
  })

  it('opens the command menu instead of navigating for "Suche"', () => {
    const { container } = render(<PrimaryRail sidebarData={sidebarData} />)

    fireEvent.click(container.querySelector('a[href="/suche"]') as HTMLElement)

    expect(mockSetCommandMenuOpen).toHaveBeenCalledWith(true)
  })

  it('links the logo to the dashboard and offers the user menu; the organisation is switched in the secondary rail', () => {
    render(<PrimaryRail sidebarData={sidebarData} />)

    expect(screen.getByRole('link', { name: 'Mietevo, zum Dashboard' })).toHaveAttribute('href', '/dashboard')
    expect(document.querySelector('[data-org-switcher-trigger]')).toBeNull()
    expect(screen.getByTestId('user-settings')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Benachrichtigungen öffnen' })).toBeInTheDocument()
  })
  it('renders the entries behind feature flags only after hydration, so the server HTML matches', async () => {
    // Server and hydration: no flag entries and no notification button, even if the browser already knows the flags
    const html = renderToString(<PrimaryRail sidebarData={sidebarData} />)
    expect(html).not.toContain('href="/dateien"')
    expect(html).not.toContain('Benachrichtigungen öffnen')

    const host = document.createElement('div')
    host.innerHTML = html
    document.body.appendChild(host)
    const errors = jest.spyOn(console, 'error').mockImplementation(() => {})
    const recoverable = jest.fn()
    let root: ReturnType<typeof hydrateRoot> | undefined
    await act(async () => {
      root = hydrateRoot(host, <PrimaryRail sidebarData={sidebarData} />, { onRecoverableError: recoverable })
    })
    expect(recoverable).not.toHaveBeenCalled()
    expect(errors.mock.calls.filter((c) => /hydrat|did not match/i.test(String(c[0])))).toHaveLength(0)
    // After hydration the flags apply
    expect(host.querySelector('a[href="/dateien"]')).not.toBeNull()
    expect(host.querySelector('[aria-label="Benachrichtigungen öffnen"]')).not.toBeNull()
    act(() => root?.unmount())
    host.remove()
    errors.mockRestore()
  })
  it('shows the labels only after hydration, so the server HTML matches for users who turned them on', async () => {
    // The preference lives in localStorage: the server never knows it, so server and hydration render icons only
    // (zustand uses the initial state as server snapshot; a store without that would break this)
    useRailLabelsStore.setState({ showLabels: true })
    const html = renderToString(<PrimaryRail sidebarData={sidebarData} />)
    expect(html).not.toContain('md:w-[68px]')

    const host = document.createElement('div')
    host.innerHTML = html
    document.body.appendChild(host)
    const errors = jest.spyOn(console, 'error').mockImplementation(() => {})
    const recoverable = jest.fn()
    let root: ReturnType<typeof hydrateRoot> | undefined
    await act(async () => {
      root = hydrateRoot(host, <PrimaryRail sidebarData={sidebarData} />, { onRecoverableError: recoverable })
    })
    expect(recoverable).not.toHaveBeenCalled()
    expect(errors.mock.calls.filter((c) => /hydrat|did not match/i.test(String(c[0])))).toHaveLength(0)
    // After hydration the preference applies: wider rail, visible labels
    expect(host.querySelector('aside')).toHaveClass('md:w-[68px]')
    act(() => root?.unmount())
    host.remove()
    errors.mockRestore()
  })

  describe('tab bar on phones', () => {
    const tabs = (container: HTMLElement) =>
      Array.from(container.querySelectorAll('nav[aria-label="Hauptnavigation"] a'))
        .filter((a) => !a.classList.contains('max-md:hidden'))
        .map((a) => a.getAttribute('href'))

    it('keeps four entries as tabs and offers all others under "Mehr"', () => {
      const { container } = render(<PrimaryRail sidebarData={sidebarData} />)
      expect(tabs(container)).toEqual(['/dashboard', '/objekte', '/mieter', '/finanzen'])

      fireEvent.click(screen.getByRole('button', { name: 'Weitere Bereiche öffnen' }))
      const more = Array.from(screen.getByRole('navigation', { name: 'Weitere Bereiche' }).querySelectorAll('a'))
      expect(more.map((a) => a.getAttribute('href'))).toEqual([
        '/suche', '/organisation', '/kontakte', '/betriebskosten', '/todos', '/dateien', '/mails', '/agenten',
      ])
      expect(screen.getByRole('button', { name: 'Benachrichtigungen' })).toBeInTheDocument()
    })

    it('fills the tabs with the entries the user may see', () => {
      const { container } = render(
        <PrimaryRail
          sidebarData={{ ...sidebarData, isOrganisationHidden: true, modulePermissions: new Set(['wohnungen', 'aufgaben']) }}
        />,
      )
      expect(new Set(tabs(container))).toEqual(new Set(['/dashboard', '/wohnungen', '/todos', '/suche']))
    })

    it('marks "Mehr" as active when the current page has no tab', () => {
      mockUsePathname.mockReturnValue('/kontakte')
      render(<PrimaryRail sidebarData={sidebarData} />)
      expect(screen.getByRole('button', { name: 'Weitere Bereiche öffnen' })).toHaveAttribute('data-active', 'true')
    })

    it('keeps the houses tab active on /wohnungen, which has no entry of its own', () => {
      mockUsePathname.mockReturnValue('/wohnungen')
      const { container } = render(<PrimaryRail sidebarData={sidebarData} />)
      expect(container.querySelector('nav a[href="/objekte"]')).toHaveAttribute('data-active', 'true')
      expect(screen.getByRole('button', { name: 'Weitere Bereiche öffnen' })).toHaveAttribute('data-active', 'false')
    })

    it('floats over the page without swallowing taps next to the pill, and <main> keeps the covered height free', () => {
      const { container } = render(<PrimaryRail sidebarData={sidebarData} />)
      const aside = container.querySelector('aside')!
      const nav = screen.getByRole('navigation', { name: 'Hauptnavigation' })
      // The fade around the pill must let taps through; only the pill and the user button take them
      expect(aside).toHaveClass('max-md:absolute', 'max-md:pointer-events-none')
      expect(nav).toHaveClass('max-md:pointer-events-auto', 'max-md:rounded-full')
      expect(nav.nextElementSibling).toHaveClass('max-md:pointer-events-auto', 'max-md:rounded-full')
      expect(DASHBOARD_ROOT_CLASS).toContain('max-md:[--mobile-nav-space:')
      expect(DASHBOARD_MAIN_CLASS.split(' ')).toContain('max-md:pb-(--mobile-bottom-space)')
    })

    it('adds the height of the AI button to the free space for users who have it', () => {
      const root = DASHBOARD_ROOT_CLASS.split(' ')
      expect(root).toContain('max-md:[--mobile-bottom-space:var(--mobile-nav-space)]')
      expect(root).toContain('max-md:[body:has([data-ai-button])_&]:[--mobile-bottom-space:calc(var(--mobile-nav-space)+4.5rem)]')
    })

    it('marks the current tab with the capsule around the entry instead of the tile', () => {
      mockUsePathname.mockReturnValue('/haeuser')
      const { container } = render(<PrimaryRail sidebarData={sidebarData} />)
      const active = container.querySelector('a[href="/objekte"]')!
      expect(active).toHaveAttribute('data-active', 'true')
      expect(active).toHaveClass('max-md:data-[active=true]:bg-foreground/[0.08]')
      expect(active.querySelector('[data-slot="rail-tile"]')).toHaveClass('max-md:bg-transparent')
    })

    it('shows only icons in the pill by default and the labels, "Mehr" included, when the user turns them on', () => {
      const labelOf = (name: string) => screen.getByRole('link', { name }).querySelector('span:not([data-slot])')
      const more = () => screen.getByRole('button', { name: 'Weitere Bereiche öffnen' })
      const { unmount } = render(<PrimaryRail sidebarData={sidebarData} />)
      // Gone below md (a hidden text would give VoiceOver a misplaced target there), so the link itself carries the name
      expect(labelOf('Objekte')).toHaveClass('sr-only', 'max-md:hidden')
      expect(screen.getByRole('link', { name: 'Objekte' })).toHaveAttribute('aria-label', 'Objekte')
      expect(more()).not.toHaveTextContent('Mehr')
      expect(more().querySelector('svg')).toHaveClass('max-md:size-6')
      expect(screen.getByRole('navigation', { name: 'Hauptnavigation' })).toHaveClass('max-md:h-14')
      unmount()

      useRailLabelsStore.setState({ showLabels: true })
      render(<PrimaryRail sidebarData={sidebarData} />)
      expect(labelOf('Objekte')).not.toHaveClass('sr-only')
      expect(screen.getByRole('link', { name: 'Objekte' })).not.toHaveAttribute('aria-label')
      expect(more()).toHaveTextContent('Mehr')
      const nav = screen.getByRole('navigation', { name: 'Hauptnavigation' })
      expect(nav).toHaveClass('max-md:h-15')
      expect(nav).not.toHaveClass('max-md:h-14')
    })
  })
})
