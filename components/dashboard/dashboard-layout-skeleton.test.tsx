import React from 'react';
import { render, screen } from '@testing-library/react';
import { usePathname } from 'next/navigation';
import { DashboardLayoutSkeleton } from './dashboard-layout-skeleton';
import {
  DASHBOARD_CONTAINER_CLASS,
  DASHBOARD_FRAME_CLASS,
  DASHBOARD_MAIN_CLASS,
  DASHBOARD_RAIL_CLASS,
  DASHBOARD_RAIL_NAV_SIZES,
  DASHBOARD_ROOT_CLASS,
} from './dashboard-layout-classes';

jest.mock('next/navigation', () => ({ usePathname: jest.fn(() => '/suche') }));
const mockUsePathname = usePathname as jest.MockedFunction<typeof usePathname>;

// The skeleton is the Suspense fallback of the dashboard layout and the hydration fallback of DashboardLayout:
// it must keep the geometry of the loaded shell, which it does by sharing the class strings with it.
describe('DashboardLayoutSkeleton', () => {
  it('is announced as a busy status', () => {
    render(<DashboardLayoutSkeleton />);

    expect(screen.getByRole('status', { name: 'Wird geladen' })).toHaveAttribute('aria-busy', 'true');
  });

  it('uses the class strings of the loaded shell for root, icon rail, frame, container and main area', () => {
    const { container } = render(<DashboardLayoutSkeleton />);
    const root = container.firstElementChild as HTMLElement;

    expect(root).toHaveClass(...DASHBOARD_ROOT_CLASS.split(' '));
    expect(root.children[0]).toHaveClass(...DASHBOARD_RAIL_CLASS.split(' '));
    expect(root.children[1]).toHaveClass(...DASHBOARD_FRAME_CLASS.split(' '));
    expect(root.children[1].firstElementChild).toHaveClass(...DASHBOARD_CONTAINER_CLASS.split(' '));
    expect(root.querySelector('main')).toHaveClass(...DASHBOARD_MAIN_CLASS.split(' '));
  });

  it('keeps the icon rail on every viewport (no bottom navigation placeholder, no responsive switching)', () => {
    const { container } = render(<DashboardLayoutSkeleton />);

    expect(container.querySelector('nav')).not.toBeInTheDocument();
    expect(container.querySelector('.desktop-sidebar-responsive, .mobile-nav-responsive')).not.toBeInTheDocument();
    expect(container.querySelector('aside')).not.toHaveClass('hidden');
  });

  it('sizes the navigation tiles like the loaded rail in its default (icons only), so nothing jumps on load', () => {
    const { container } = render(<DashboardLayoutSkeleton />);
    const tiles = container.querySelectorAll('aside .rounded-\\[10px\\]');

    expect(tiles.length).toBeGreaterThan(0);
    tiles.forEach((tile) => expect(tile).toHaveClass(DASHBOARD_RAIL_NAV_SIZES.iconsOnly.tile));
  });

  it('puts the logo in the same tile as the loaded rail, so the navigation below does not move on load', () => {
    const { container } = render(<DashboardLayoutSkeleton />);

    expect(container.querySelector('aside')!.firstElementChild).toHaveClass(
      'rounded-[10px]',
      DASHBOARD_RAIL_NAV_SIZES.iconsOnly.tile,
    );
  });

  it('shows only the entries every user sees, so no entry of the loaded rail moves', () => {
    render(<DashboardLayoutSkeleton />);

    // Dashboard and Suche come first for everyone; all later entries depend on permissions or feature flags
    ['Dashboard', 'Suche'].forEach((title) => expect(screen.getByText(title)).toBeInTheDocument());
    ['Organisation', 'Häuser', 'Wohnungen', 'Mieter', 'Kontakte', 'Finanzen', 'Abrechnung', 'Aufgaben', 'Dokumente'].forEach(
      (title) => expect(screen.queryByText(title)).not.toBeInTheDocument(),
    );
  });

  it.each(['/haeuser', '/betriebskosten', '/wohnungen', '/mieter', '/mails', '/dateien', '/organisation', '/dashboard'])('reserves the rail column and shows the top bar on %s (secondary rail)', (path) => {
    mockUsePathname.mockReturnValue(path);
    const { container } = render(<DashboardLayoutSkeleton />);
    const shellContainer = container.querySelector('main')!.parentElement!;

    // Column first, then main: the same order and classes as the host in ShellContainer (>= lg only)
    expect(shellContainer.firstElementChild).toHaveClass('hidden', 'lg:flex', 'lg:w-[248px]', 'lg:shrink-0', 'border-r', 'bg-surface-rail');
    expect(container.querySelector('main')!.firstElementChild).toHaveClass('h-shell-bar');
  });

  it('leaves column and top bar out on routes without a rail', () => {
    // Eine Route, die keine Seite des neuen Layouts ist (bleibt es auch, wenn weitere Seiten migriert werden)
    mockUsePathname.mockReturnValue('/suche');
    const { container } = render(<DashboardLayoutSkeleton />);

    expect(container.querySelector('main')!.parentElement!.firstElementChild!.tagName).toBe('MAIN');
    expect(container.querySelector('main')).toBeEmptyDOMElement();
  });

  it('shows the navigation as one labelled list without group separators', () => {
    const { container } = render(<DashboardLayoutSkeleton />);

    expect(container.querySelectorAll('aside .h-px')).toHaveLength(0);
    expect(container.querySelector('aside')).toHaveTextContent('Suche');
  });
});
