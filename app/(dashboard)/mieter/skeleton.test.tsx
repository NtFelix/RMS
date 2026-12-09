import { render, screen } from '@testing-library/react';
import { MieterSkeleton } from './skeleton';
import { RAIL_ROUTES } from '@/components/dashboard/shell/rail-routes';
import { TENANT_TABLE_GRID_TEMPLATE, TENANT_TABLE_MIN_WIDTH } from '@/components/tables/tenant-table-columns';

describe('MieterSkeleton', () => {
  it('belongs to a route with a reserved rail column and announces itself', () => {
    render(<MieterSkeleton />);

    // Ohne den Eintrag in RAIL_ROUTES fehlt dem Shell-Skeleton die Spalte und main springt beim Laden um 248 px
    expect(RAIL_ROUTES).toContain('/mieter');
    expect(screen.getByRole('status', { name: 'Mieter werden geladen' })).toHaveAttribute('aria-busy', 'true');
  });

  it('renders the rail with the same title and sections as the loaded page', () => {
    render(<MieterSkeleton />);

    expect(screen.getByRole('heading', { name: 'Mieter' })).toBeInTheDocument();
    ['Ansichten', 'Kennzahlen', 'Filter'].forEach((label) => expect(screen.getByText(label)).toBeInTheDocument());
  });

  it('uses the measured row heights of the tenant table: 69 px on phones, 71 px from md', () => {
    const { container } = render(<MieterSkeleton />);

    const rows = container.querySelectorAll('[class*="h-[69px]"]');
    expect(rows).toHaveLength(8);
    rows.forEach((row) => expect(row).toHaveClass('h-[69px]', 'md:h-[71px]'));
    // Avatar wie in der echten Zeile
    expect(container.querySelectorAll('[role=status] .size-9.rounded-full')).toHaveLength(8);
  });

  it('uses the column grid and minimum width of the tenant table in header and rows, inside the same scroll wrapper', () => {
    const { container } = render(<MieterSkeleton />);

    // Wie die echte Tabelle: Scroll-Wrapper mit -mx-4 sm:mx-0, darin Kopfzeile und Zeilen mit Mindestbreite
    const wrapper = container.querySelector('[role=status] .overflow-x-auto');
    expect(wrapper).toHaveClass('-mx-4', 'sm:mx-0');
    const head = container.querySelector('[class*="border-foreground/15"]') as HTMLElement;
    expect(head.parentElement).toHaveStyle({ minWidth: `${TENANT_TABLE_MIN_WIDTH}px` });
    const rows = Array.from(container.querySelectorAll('[class*="h-[69px]"]')) as HTMLElement[];
    [head, ...rows].forEach((row) => {
      expect(row.style.gridTemplateColumns).toBe(TENANT_TABLE_GRID_TEMPLATE);
      expect(row.children).toHaveLength(7);
    });
  });
});
