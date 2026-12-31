import { render, screen } from '@testing-library/react';
import { WohnungenSkeleton } from './skeleton';
import { RAIL_ROUTES } from '@/components/dashboard/shell/rail-routes';
import { APARTMENT_TABLE_GRID_TEMPLATE, APARTMENT_TABLE_MIN_WIDTH } from '@/components/tables/apartment-table-columns';

describe('WohnungenSkeleton', () => {
  it('belongs to a route with a reserved rail column and announces itself', () => {
    render(<WohnungenSkeleton />);

    // Ohne den Eintrag in RAIL_ROUTES fehlt dem Shell-Skeleton die Spalte und main springt beim Laden um 248 px
    expect(RAIL_ROUTES).toContain('/wohnungen');
    expect(screen.getByRole('status', { name: 'Wohnungen werden geladen' })).toHaveAttribute('aria-busy', 'true');
  });

  it('renders only the table placeholder: rail and top bar belong to the objekte layout', () => {
    const { container } = render(<WohnungenSkeleton />);

    // Rail und Top-Bar stehen im Layout und bleiben beim Laden sichtbar, der Skeleton ersetzt nur den Inhalt
    expect(screen.queryByRole('heading')).not.toBeInTheDocument();
    ['Übersicht', 'Ansichten', 'Kennzahlen', 'Filter'].forEach((label) =>
      expect(screen.queryByText(label)).not.toBeInTheDocument(),
    );
    expect(screen.queryByRole('banner')).not.toBeInTheDocument();
    expect(document.querySelector('.divide-y')).not.toBeInTheDocument();
    expect(container.querySelector('[role=status] .overflow-x-auto')).toBeInTheDocument();
  });

  it('uses the measured row heights of the table: 55 px on phones, 71 px from md', () => {
    const { container } = render(<WohnungenSkeleton />);

    const rows = container.querySelectorAll('[class*="h-[55px]"]');
    expect(rows).toHaveLength(8);
    rows.forEach((row) => expect(row).toHaveClass('h-[55px]', 'md:h-[71px]'));
  });

  it('uses the column grid and minimum width of the table in header and rows, inside the same scroll wrapper', () => {
    const { container } = render(<WohnungenSkeleton />);

    // Wie die echte Tabelle: Scroll-Wrapper mit -mx-4 sm:mx-0, darin Kopfzeile und Zeilen mit Mindestbreite
    const wrapper = container.querySelector('[role=status] .overflow-x-auto');
    expect(wrapper).toHaveClass('-mx-4', 'sm:mx-0');
    const head = container.querySelector('[class*="border-foreground/15"]') as HTMLElement;
    expect(head.parentElement).toHaveStyle({ minWidth: `${APARTMENT_TABLE_MIN_WIDTH}px` });
    const rows = Array.from(container.querySelectorAll('[class*="h-[55px]"]')) as HTMLElement[];
    [head, ...rows].forEach((row) => {
      expect(row.style.gridTemplateColumns).toBe(APARTMENT_TABLE_GRID_TEMPLATE);
      expect(row.children).toHaveLength(8);
    });
  });
});
