import { render, screen } from '@testing-library/react';
import { KontakteSkeleton } from './skeleton';
import {
  KONTAKT_ANREDE_SKELETON_CLASS,
  KONTAKT_TABLE_GRID_CLASS,
  KONTAKT_TABLE_MIN_WIDTH,
  kontaktTableGridTemplate,
} from '@/components/kontakte/kontakte-table-columns';

// Das Raster steht als CSS-Variablen (ohne und mit Anrede-Spalte), die Klasse wählt ab 2xl das Raster mit Anrede
const gridRows = (container: HTMLElement) =>
  Array.from(container.querySelectorAll<HTMLElement>('div.grid')).filter((el) => el.style.getPropertyValue('--kontakt-grid'));
const tracks = (template: string) => template.match(/minmax\([^)]*\)|\S+/g) ?? [];
const grids = (row: HTMLElement) => ({
  ohne: row.style.getPropertyValue('--kontakt-grid'),
  mit: row.style.getPropertyValue('--kontakt-grid-2xl'),
});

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
    rows.forEach((row) => {
      expect(grids(row)).toEqual({ ohne: kontaktTableGridTemplate(true, false), mit: kontaktTableGridTemplate(true, true) });
      expect(row.className).toContain(KONTAKT_TABLE_GRID_CLASS);
    });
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
      expect(grids(row)).toEqual({ ohne: kontaktTableGridTemplate(false, false), mit: kontaktTableGridTemplate(false, true) });
      expect(row.children).toHaveLength(6);
    });
  });

  it('hides the anrede cell below 2xl in header and rows, so the cells match the grid without the anrede track', () => {
    const { container } = render(<KontakteSkeleton />);

    gridRows(container).forEach((row) => {
      const hidden = Array.from(row.children).filter((cell) => cell.classList.contains('hidden'));
      expect(hidden).toHaveLength(1);
      expect(Array.from(row.children).indexOf(hidden[0])).toBe(1); // zweite Spalte = Anrede
      expect(hidden[0]).toHaveClass(...KONTAKT_ANREDE_SKELETON_CLASS.split(' '));
      // 7 Zellen, aber unter 2xl nur 6 Spuren: die ausgeblendete Zelle nimmt keinen Platz
      expect(tracks(grids(row).ohne)).toHaveLength(row.children.length - 1);
      expect(tracks(grids(row).mit)).toHaveLength(row.children.length);
    });
  });
});
