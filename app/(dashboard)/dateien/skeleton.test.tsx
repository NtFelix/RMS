import { render, screen } from '@testing-library/react';
import { DateienSkeleton } from './skeleton';
import { RAIL_ROUTES } from '@/components/dashboard/shell/rail-routes';
import { CATEGORY_OPTIONS } from '@/components/cloud-storage/storage-view-options';
import { STORAGE_HINT_CLASS } from '@/components/cloud-storage/storage-rail-classes';

describe('DateienSkeleton', () => {
  it('belongs to a route with a reserved rail column and announces itself', () => {
    render(<DateienSkeleton />);

    // Ohne den Eintrag in RAIL_ROUTES fehlt dem Shell-Skeleton die Spalte und main springt beim Laden um 248 px
    expect(RAIL_ROUTES).toContain('/dateien');
    expect(screen.getByRole('status', { name: 'Dokumente werden geladen' })).toHaveAttribute('aria-busy', 'true');
  });

  it('renders the rail with the same title and sections as the loaded page', () => {
    render(<DateienSkeleton />);

    expect(screen.getByRole('heading', { name: 'Dokumente' })).toBeInTheDocument();
    ['Speicher', 'Kategorien', 'Ordner'].forEach((label) => expect(screen.getByText(label)).toBeInTheDocument());
  });

  it('has the rows of the loaded storage card: storage with hint, then two single-line rows', () => {
    render(<DateienSkeleton />);

    // Die Rail wird in den Host der Shell gerendert (Portal), daher über das Dokument suchen
    const stats = document.querySelector('.divide-y') as HTMLElement;
    expect(stats).toHaveClass('bg-surface-container');
    expect(stats.children).toHaveLength(3);
    // Erste Zeile: Wertzeile 20 px und Hinweis in der Höhe des echten Hinweises (28 px, in jedem Zustand gleich)
    const first = stats.children[0] as HTMLElement;
    expect(first).toHaveClass('px-3', 'py-2.5');
    expect((first.firstElementChild as HTMLElement)).toHaveClass('h-5');
    expect(first.lastElementChild).toHaveClass(...STORAGE_HINT_CLASS.split(' '));
    // Weitere Zeilen: 20 px Zeile in py-2.5 (ein festes h-10 würde die 1 px der Trennlinie verlieren)
    Array.from(stats.children).slice(1).forEach((row) => {
      expect(row).toHaveClass('py-2.5');
      expect(row).not.toHaveClass('h-10');
    });
  });

  it('has one category row per quick filter plus "Alle"', () => {
    render(<DateienSkeleton />);

    const section = screen.getByText('Kategorien').closest('section') as HTMLElement;
    // Kopfzeile der Sektion + eine Zeile pro Kategorie
    expect(section.children).toHaveLength(1 + CATEGORY_OPTIONS.length + 1);
  });

  it('shows the folder tree as filter row with two buttons, then the rows (same as the loading state of the tree)', () => {
    render(<DateienSkeleton />);

    const section = screen.getByText('Ordner').closest('section') as HTMLElement;
    const tree = section.lastElementChild as HTMLElement;
    expect(tree).toHaveClass('px-1', 'gap-2');
    expect(tree.firstElementChild!.children).toHaveLength(3);
    expect(tree.lastElementChild!.children).toHaveLength(4);
  });

  it('uses the same card grid as the loaded folder', () => {
    const { container } = render(<DateienSkeleton />);

    const grid = container.querySelector('[role=status] .grid') as HTMLElement;
    expect(grid).toHaveClass('grid-cols-2', 'sm:grid-cols-3', 'md:grid-cols-4', 'xl:grid-cols-6', '2xl:grid-cols-8', 'gap-4');
    expect(grid.children).toHaveLength(12);
  });
});
