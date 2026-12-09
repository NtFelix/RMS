import { render, screen } from '@testing-library/react';
import MailsLoading from './loading';
import { MailsSkeleton } from './skeleton';
import { RAIL_ROUTES } from '@/components/dashboard/shell/rail-routes';
import { MAILS_TABLE_GRID_TEMPLATE, MAILS_TABLE_MIN_WIDTH } from '@/components/mails-table-columns';

describe('E-Mails loading state', () => {
  it('announces itself as a busy status', () => {
    render(<MailsSkeleton />);

    expect(screen.getByRole('status', { name: 'E-Mails werden geladen' })).toHaveAttribute('aria-busy', 'true');
  });

  it('is the loading.tsx of the route', () => {
    expect(MailsLoading).toBe(MailsSkeleton);
  });

  it('belongs to a route with a reserved rail column', () => {
    // Ohne den Eintrag in RAIL_ROUTES fehlt dem Shell-Skeleton die Spalte und main springt beim Laden um 248 px
    expect(RAIL_ROUTES).toContain('/mails');
  });

  it('renders the rail with the same title and sections as the loaded page', () => {
    render(<MailsSkeleton />);

    expect(screen.getByRole('heading', { name: 'E-Mails' })).toBeInTheDocument();
    ['Ordner', 'Kennzahlen'].forEach((label) => expect(screen.getByText(label)).toBeInTheDocument());
  });

  it('uses the measured row heights of the table: 65 px on phones, 71 px from md', () => {
    const { container } = render(<MailsSkeleton />);

    const rows = container.querySelectorAll('[class*="h-[65px]"]');
    expect(rows).toHaveLength(8);
    rows.forEach((row) => expect(row).toHaveClass('h-[65px]', 'md:h-[71px]'));
  });

  it('uses the column grid and minimum width of the table in header and rows, inside the same scroll wrapper', () => {
    const { container } = render(<MailsSkeleton />);

    // Wie die echte Tabelle: Scroll-Wrapper mit -mx-4 sm:mx-0, darin Kopfzeile und Zeilen mit Mindestbreite
    const wrapper = container.querySelector('[role=status] .overflow-x-auto');
    expect(wrapper).toHaveClass('-mx-4', 'sm:mx-0');
    const head = container.querySelector('[class*="border-foreground/15"]') as HTMLElement;
    expect(head.parentElement).toHaveStyle({ minWidth: `${MAILS_TABLE_MIN_WIDTH}px` });
    const rows = Array.from(container.querySelectorAll('[class*="h-[65px]"]')) as HTMLElement[];
    [head, ...rows].forEach((row) => {
      expect(row.style.gridTemplateColumns).toBe(MAILS_TABLE_GRID_TEMPLATE);
      expect(row.children).toHaveLength(7);
    });
  });
});
