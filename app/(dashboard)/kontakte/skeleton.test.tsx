import { render, screen } from '@testing-library/react';
import { KontakteSkeleton } from './skeleton';
import { KONTAKT_TABLE_MIN_WIDTH, kontaktTableGridTemplate } from '@/components/kontakte/kontakte-table-columns';

const gridRows = (container: HTMLElement) =>
  Array.from(container.querySelectorAll<HTMLElement>('div.grid')).filter((el) => el.style.gridTemplateColumns);

describe('KontakteSkeleton', () => {
  it('announces itself and shows the rail section of the real page without a KPI row', () => {
    render(<KontakteSkeleton />);

    expect(screen.getByRole('status', { name: 'Kontakte werden geladen' })).toHaveAttribute('aria-busy', 'true');
    expect(screen.queryByText('Kontakte gesamt')).not.toBeInTheDocument();
  });

  it('uses the column grid and the minimum width of the real table in the same scroll wrapper', () => {
    const { container } = render(<KontakteSkeleton />);

    const rows = gridRows(container);
    // Kopfzeile + 8 Zeilen
    expect(rows).toHaveLength(9);
    rows.forEach((row) => expect(row.style.gridTemplateColumns).toBe(kontaktTableGridTemplate(true)));
    const inner = rows[0].parentElement!;
    expect(inner).toHaveStyle({ minWidth: `${KONTAKT_TABLE_MIN_WIDTH}px` });
    expect(inner.parentElement).toHaveClass('overflow-x-auto', '-mx-4', 'sm:mx-0');
  });

  it('has one cell per grid track in header and rows', () => {
    const { container } = render(<KontakteSkeleton />);

    gridRows(container).forEach((row) => expect(row.children).toHaveLength(7));
  });

  it('has the row height of the real rows (65 px) and the header height of the real header', () => {
    const { container } = render(<KontakteSkeleton />);

    const [kopf, ...zeilen] = gridRows(container);
    expect(kopf).toHaveClass('h-10', 'md:h-12');
    zeilen.forEach((zeile) => expect(zeile).toHaveClass('h-[65px]'));
  });

  it('drops the actions track and cell without rights to edit or delete', () => {
    const { container } = render(<KontakteSkeleton mitAktionen={false} />);

    const rows = gridRows(container);
    rows.forEach((row) => {
      expect(row.style.gridTemplateColumns).toBe(kontaktTableGridTemplate(false));
      expect(row.children).toHaveLength(6);
    });
  });
});
