import { render, screen } from '@testing-library/react';
import { FinanzenSkeleton } from './skeleton';
import { RAIL_ROUTES } from '@/components/dashboard/shell/rail-routes';
import { FINANCE_TABLE_GRID_TEMPLATE, FINANCE_TABLE_MIN_WIDTH } from '@/components/tables/finance-table-columns';

describe('FinanzenSkeleton', () => {
  it('belongs to a route with a reserved rail column and announces itself', () => {
    render(<FinanzenSkeleton />);

    // Ohne den Eintrag in RAIL_ROUTES fehlt dem Shell-Skeleton die Spalte und main springt beim Laden um 248 px
    expect(RAIL_ROUTES).toContain('/finanzen');
    expect(screen.getByRole('status', { name: 'Finanzen werden geladen' })).toHaveAttribute('aria-busy', 'true');
  });

  it('uses the row height of the table (36 px avatar + 2 x 16 px padding + 1 px border) on all widths', () => {
    const { container } = render(<FinanzenSkeleton />);

    const rows = container.querySelectorAll('[class*="h-[69px]"]');
    expect(rows).toHaveLength(8);
    rows.forEach((row) => expect(row.className).not.toMatch(/md:h-/));
  });

  it('uses the column grid and minimum width of the table in header and rows, inside the same scroll wrapper', () => {
    const { container } = render(<FinanzenSkeleton />);

    // Wie die echte Tabelle: Scroll-Wrapper mit -mx-4 sm:mx-0, darin Kopfzeile und Zeilen mit Mindestbreite
    const wrapper = container.querySelector('[role=status] .overflow-x-auto');
    expect(wrapper).toHaveClass('-mx-4', 'sm:mx-0');
    const head = container.querySelector('[class*="border-foreground/15"]') as HTMLElement;
    expect(head.parentElement).toHaveStyle({ minWidth: `${FINANCE_TABLE_MIN_WIDTH}px` });
    const rows = Array.from(container.querySelectorAll('[class*="h-[69px]"]')) as HTMLElement[];
    [head, ...rows].forEach((row) => {
      expect(row.style.gridTemplateColumns).toBe(FINANCE_TABLE_GRID_TEMPLATE);
      expect(row.children).toHaveLength(7);
    });
  });
});
