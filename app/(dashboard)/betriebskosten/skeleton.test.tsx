import { render, screen } from '@testing-library/react';
import { BetriebskostenSkeleton } from './skeleton';
import { RAIL_ROUTES } from '@/components/dashboard/shell/rail-routes';
import { RAIL_STAT_STACKED_CLASS } from '@/components/dashboard/dashboard-layout-classes';
import {
  OPERATING_COSTS_TABLE_GRID_TEMPLATE,
  OPERATING_COSTS_TABLE_MIN_WIDTH,
} from '@/components/tables/operating-costs-table-columns';

describe('BetriebskostenSkeleton', () => {
  it('belongs to a route with a reserved rail column and announces itself', () => {
    render(<BetriebskostenSkeleton />);

    // Ohne den Eintrag in RAIL_ROUTES fehlt dem Shell-Skeleton die Spalte und main springt beim Laden um 248 px
    expect(RAIL_ROUTES).toContain('/betriebskosten');
    expect(screen.getByRole('status', { name: 'Betriebskosten werden geladen' })).toHaveAttribute('aria-busy', 'true');
  });

  it('renders the rail with the same title and sections as the loaded page', () => {
    render(<BetriebskostenSkeleton />);

    expect(screen.getByRole('heading', { name: 'Betriebskosten' })).toBeInTheDocument();
    ['Ansichten', 'Kennzahlen', 'Filter'].forEach((label) => expect(screen.getByText(label)).toBeInTheDocument());
  });

  it('has as many key figures as the loaded rail (four rows)', () => {
    render(<BetriebskostenSkeleton />);

    // Die Rail wird in den Host der Shell gerendert (Portal), daher über das Dokument suchen
    const stats = document.querySelector('.divide-y') as HTMLElement;
    expect(stats.children).toHaveLength(4);
  });

  it('draws the key figures in the stacked geometry of the real rail (title line 16 px, value line 24 px)', () => {
    render(<BetriebskostenSkeleton />);

    const stats = document.querySelector('.divide-y') as HTMLElement;
    Array.from(stats.children).forEach((row) => {
      expect(row.className).toBe(RAIL_STAT_STACKED_CLASS);
      expect(row.children).toHaveLength(2);
      expect(row.children[0]).toHaveClass('h-4');
      expect(row.children[1]).toHaveClass('h-6');
    });
  });

  it('uses the measured row heights of the table: 55 px on phones, 71 px from md', () => {
    const { container } = render(<BetriebskostenSkeleton />);

    const rows = container.querySelectorAll('[class*="h-[55px]"]');
    expect(rows).toHaveLength(8);
    rows.forEach((row) => expect(row).toHaveClass('h-[55px]', 'md:h-[71px]'));
  });

  it('uses the column grid and minimum width of the table in header and rows, inside the same scroll wrapper', () => {
    const { container } = render(<BetriebskostenSkeleton />);

    // Wie die echte Tabelle: Scroll-Wrapper mit -mx-4 sm:mx-0, darin Kopfzeile und Zeilen mit Mindestbreite
    const wrapper = container.querySelector('[role=status] .overflow-x-auto');
    expect(wrapper).toHaveClass('-mx-4', 'sm:mx-0');
    const head = container.querySelector('[class*="border-foreground/15"]') as HTMLElement;
    expect(head.parentElement).toHaveStyle({ minWidth: `${OPERATING_COSTS_TABLE_MIN_WIDTH}px` });
    const rows = Array.from(container.querySelectorAll('[class*="h-[55px]"]')) as HTMLElement[];
    [head, ...rows].forEach((row) => {
      expect(row.style.gridTemplateColumns).toBe(OPERATING_COSTS_TABLE_GRID_TEMPLATE);
      expect(row.children).toHaveLength(8);
    });
  });
});
