import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { KontakteTable } from './kontakte-table';
import {
  KONTAKT_ANREDE_CELL_CLASS,
  KONTAKT_ANREDE_COL_CLASS,
  KONTAKT_TABLE_COLUMNS,
  KONTAKT_TABLE_MIN_WIDTH,
  KONTAKT_TABLE_NAME_SHARE,
  KONTAKT_TABLE_ORT_SHARE,
} from './kontakte-table-columns';
import type { KontaktZeile } from '@/app/kontakte-actions';

const zeile = (extra: Partial<KontaktZeile> = {}): KontaktZeile =>
  ({
    id: '1',
    anrede: 'keine_angabe',
    vorname: 'Anna',
    nachname: 'Alpha',
    email: 'anna@example.test',
    telefon: '+49 000 0000000',
    strasse: null,
    plz: null,
    ort: 'Beispielstadt',
    anzeigename: 'Anna Alpha',
    istMieter: false,
    istBewerber: false,
    ...extra,
  }) as KontaktZeile;

const renderTable = (props: Partial<React.ComponentProps<typeof KontakteTable>> = {}) =>
  render(
    <KontakteTable
      kontakte={[zeile()]}
      hatPersonen
      sortKey="name"
      sortDirection="asc"
      onSortChange={jest.fn()}
      canEdit
      canDelete
      onEdit={jest.fn()}
      onDelete={jest.fn()}
      {...props}
    />
  );

const colgroupHtml = (container: HTMLElement) => container.querySelector('colgroup')?.outerHTML;

describe('KontakteTable: festes Spaltenraster', () => {
  it('uses table-fixed with a minimum width, so the content cannot widen or squeeze the columns', () => {
    const { container } = renderTable();

    const table = container.querySelector('table')!;
    expect(table).toHaveClass('table-fixed');
    expect(table).toHaveStyle({ minWidth: `${KONTAKT_TABLE_MIN_WIDTH}px` });
    // Der Platz der Seite bei 1280 px Viewport (906 px) reicht ohne horizontales Scrollen
    expect(KONTAKT_TABLE_MIN_WIDTH).toBeLessThanOrEqual(906);
  });

  it('defines every column width in a colgroup: fixed px, shares for name and place, the rest for the e-mail', () => {
    const { container } = renderTable();

    const cols = Array.from(container.querySelectorAll('colgroup > col')) as HTMLElement[];
    expect(cols.map((col) => col.style.width)).toEqual([
      `${KONTAKT_TABLE_NAME_SHARE}%`,
      `${KONTAKT_TABLE_COLUMNS.anrede}px`,
      '', // E-Mail: Rest
      `${KONTAKT_TABLE_COLUMNS.telefon}px`,
      `${KONTAKT_TABLE_ORT_SHARE}%`,
      `${KONTAKT_TABLE_COLUMNS.rollen}px`,
      `${KONTAKT_TABLE_COLUMNS.aktionen}px`,
    ]);
    // Breiten stehen nur im colgroup, nicht als Klassen an Kopf- oder Datenzellen
    expect(container.innerHTML).not.toMatch(/w-\[\d+px\]/);
  });

  it('has one <col> per column, also without the actions column', () => {
    const mit = renderTable();
    expect(mit.container.querySelectorAll('colgroup > col')).toHaveLength(7);
    expect(mit.container.querySelectorAll('thead th')).toHaveLength(7);
    mit.unmount();

    const ohne = renderTable({ canEdit: false, canDelete: false });
    expect(ohne.container.querySelectorAll('colgroup > col')).toHaveLength(6);
    expect(ohne.container.querySelectorAll('thead th')).toHaveLength(6);
  });

  it('hides the anrede column below 2xl: col, header cell and data cells together', () => {
    const { container } = renderTable({ kontakte: [zeile({ id: '1' }), zeile({ id: '2' })] });

    const cols = Array.from(container.querySelectorAll('colgroup > col'));
    expect(cols[1]).toHaveClass(...KONTAKT_ANREDE_COL_CLASS.split(' '));
    expect(cols.filter((col) => col.classList.contains('hidden'))).toHaveLength(1);

    const heads = screen.getAllByRole('columnheader');
    expect(heads[1]).toHaveTextContent('Anrede');
    expect(heads[1]).toHaveClass(...KONTAKT_ANREDE_CELL_CLASS.split(' '));
    expect(heads.filter((th) => th.classList.contains('hidden'))).toHaveLength(1);

    screen.getAllByRole('row').slice(1).forEach((row) => {
      const cells = Array.from((row as HTMLTableRowElement).cells);
      expect(cells[1].querySelector('[data-hover-anchor="anrede"]')).toBeInTheDocument();
      expect(cells[1]).toHaveClass(...KONTAKT_ANREDE_CELL_CLASS.split(' '));
      expect(cells.filter((td) => td.classList.contains('hidden'))).toHaveLength(1);
    });
  });

  it('spans the empty state only over the always visible columns (a colSpan beyond the columns shifts the fixed grid)', () => {
    const mit = renderTable({ kontakte: [] });
    expect(screen.getByText('Keine Personen gefunden.')).toHaveAttribute('colspan', '6');
    mit.unmount();

    renderTable({ kontakte: [], canEdit: false, canDelete: false, hatPersonen: false });
    expect(screen.getByText('Noch keine Personen angelegt.')).toHaveAttribute('colspan', '5');
  });

  it('keeps the same column grid for every data situation (empty cells, both roles, long values)', () => {
    const grids = [
      renderTable(),
      renderTable({ kontakte: [] }),
      renderTable({ kontakte: [zeile({ istMieter: true, istBewerber: true, email: 'x'.repeat(200) + '@example.test' })] }),
      renderTable({ kontakte: [zeile({ email: null, telefon: null, ort: null })] }),
    ].map(({ container }) => colgroupHtml(container));

    expect(grids[0]).toBeTruthy();
    grids.forEach((grid) => expect(grid).toBe(grids[0]));
  });

  it('shows the text cells on one line with an ellipsis instead of wrapping or widening the column', () => {
    renderTable();

    const row = screen.getAllByRole('row')[1];
    ['name', 'anrede', 'email', 'telefon', 'ort'].forEach((key) => {
      const anchor = row.querySelector(`[data-hover-anchor="${key}"]`);
      expect(anchor).toBeInTheDocument();
      expect(anchor).toHaveClass('truncate');
    });
    // Die Rollen-Spalte schneidet ab, statt umzubrechen
    expect(row.querySelector('[data-hover-anchor="rollen"]')).toHaveClass('overflow-hidden');
    Array.from((row as HTMLTableRowElement).cells).slice(0, 6).forEach((cell) => expect(cell.innerHTML).not.toContain('whitespace-nowrap'));
  });

  it('does not put a native title on the cells (the hover card shows the full text)', () => {
    const { container } = renderTable();

    expect(container.querySelector('tbody [title]')).toBeNull();
  });

  it('uses md: padding variants for the actions column, so TableCell md:p-4 does not push the buttons out of the column', () => {
    renderTable();

    const row = screen.getAllByRole('row')[1];
    const aktionen = (row as HTMLTableRowElement).cells[6];
    expect(aktionen).toHaveClass('pl-0', 'pr-2', 'md:pl-0', 'md:pr-2');
    // Alle Zellen und Kopfzellen: gleicher Rand auch ab md (kein md:px-4 aus den Primitives)
    Array.from((row as HTMLTableRowElement).cells).slice(0, 6).forEach((cell) => expect(cell).toHaveClass('px-3', 'md:px-3'));
    screen.getAllByRole('columnheader').forEach((th) => expect(th).toHaveClass('md:px-3'));
  });

  it('shows the roles as badges and a dash without a role', () => {
    renderTable({
      kontakte: [
        zeile({ id: '1', istMieter: true, istBewerber: true }),
        zeile({ id: '2', anzeigename: 'Ohne Rolle' }),
      ],
    });

    const [beide, keine] = screen.getAllByRole('row').slice(1);
    expect(within(beide).getByText('Mieter')).toBeInTheDocument();
    expect(within(beide).getByText('Bewerber')).toBeInTheDocument();
    expect(within(keine).queryByText('Mieter')).not.toBeInTheDocument();
    expect(keine.querySelector('[data-hover-anchor="rollen"]')).toHaveTextContent('-');
  });
});

// Hover-Karte: eine geteilte Karte, erst beim Hover/Fokus gemountet, nur an wirklich abgeschnittenen Zellen
describe('KontakteTable: Hover-Karte', () => {
  const kontakt = zeile({
    id: '1',
    anrede: 'frau',
    anzeigename: 'Annabelle Beispiel-Musterfrau von und zu Platzhalterhausen',
    email: 'annabelle.beispiel-musterfrau@sehr-lange-domain.example',
    telefon: '+49 (0) 000 0000000 Durchwahl 0000',
    strasse: 'Beispielweg 1',
    plz: '00000',
    ort: 'Beispielstadt',
    istMieter: true,
    istBewerber: true,
  });

  let truncated = true;
  // jsdom hat kein Layout: scrollWidth/clientWidth steuern, ob eine Zelle als abgeschnitten gilt
  beforeAll(() => {
    Object.defineProperty(HTMLElement.prototype, 'scrollWidth', { configurable: true, get() { return truncated && this.hasAttribute('data-hover-anchor') ? 400 : 0; } });
    Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get() { return this.hasAttribute('data-hover-anchor') ? 100 : 0; } });
  });
  afterAll(() => {
    delete (HTMLElement.prototype as unknown as Record<string, unknown>).scrollWidth;
    delete (HTMLElement.prototype as unknown as Record<string, unknown>).clientWidth;
  });
  beforeEach(() => {
    truncated = true;
  });

  const anchor = (key: string) => screen.getAllByRole('row')[1].querySelector(`[data-hover-anchor="${key}"]`) as HTMLElement;
  const pointerOver = (el: HTMLElement, pointerType = 'mouse') => {
    // jsdom kennt PointerEvent nicht überall: pointerType am Event setzen, wie ein Browser es liefert
    const event = new Event('pointerover', { bubbles: true });
    Object.defineProperty(event, 'pointerType', { value: pointerType });
    act(() => { el.dispatchEvent(event); });
  };
  const card = () => screen.queryByTestId('kontakt-hover-card');

  it('mounts nothing before the first hover or focus', () => {
    renderTable({ kontakte: [kontakt] });

    expect(card()).not.toBeInTheDocument();
    expect(document.querySelector('[data-radix-popper-content-wrapper]')).not.toBeInTheDocument();
    expect(document.querySelector('span[aria-hidden="true"][style*="fixed"]')).not.toBeInTheDocument();
  });

  it('shows all data of the person when a truncated cell is hovered', async () => {
    renderTable({ kontakte: [kontakt] });

    pointerOver(anchor('email'));

    const content = await screen.findByTestId('kontakt-hover-card');
    expect(within(content).getByText(kontakt.anzeigename)).toBeInTheDocument();
    expect(within(content).getByText('Frau')).toBeInTheDocument();
    expect(within(content).getByText(kontakt.email!)).toBeInTheDocument();
    expect(within(content).getByText(kontakt.telefon!)).toBeInTheDocument();
    // Anschrift: Straße und PLZ/Ort, die in der Tabelle gar nicht stehen
    expect(content).toHaveTextContent('Beispielweg 1');
    expect(content).toHaveTextContent('00000 Beispielstadt');
    // alle Rollen, auch wenn die Spalte sie abschneidet
    expect(within(content).getByText('Mieter, Bewerber')).toBeInTheDocument();
  });

  it('leaves out what the person does not have (no anrede, no address, no role)', async () => {
    renderTable({ kontakte: [zeile({ anzeigename: 'Nur Name', email: null, telefon: null, ort: null })] });

    pointerOver(anchor('name'));

    const content = await screen.findByTestId('kontakt-hover-card');
    expect(content).toHaveTextContent('Nur Name');
    ['Anrede', 'E-Mail', 'Telefon', 'Anschrift', 'Rollen'].forEach((label) =>
      expect(within(content).queryByText((text) => text.startsWith(`${label}:`))).not.toBeInTheDocument()
    );
  });

  it('shows no card for cells that are not truncated', async () => {
    truncated = false;
    renderTable({ kontakte: [kontakt] });

    pointerOver(anchor('email'));
    await new Promise((resolve) => setTimeout(resolve, 600));

    expect(card()).not.toBeInTheDocument();
  });

  it('shows no card on touch input (no hover there; the row tap opens the editor)', async () => {
    renderTable({ kontakte: [kontakt] });

    pointerOver(anchor('email'), 'touch');
    await new Promise((resolve) => setTimeout(resolve, 600));

    expect(card()).not.toBeInTheDocument();
  });

  it('opens on keyboard focus of the row and closes with Escape', async () => {
    const originalMatches = Element.prototype.matches;
    const matches = jest.spyOn(Element.prototype, 'matches').mockImplementation(function (this: Element, selector: string) {
      return selector === ':focus-visible' ? true : originalMatches.call(this, selector);
    });
    try {
      renderTable({ kontakte: [kontakt] });

      act(() => { screen.getAllByRole('row')[1].focus(); });
      expect(await screen.findByTestId('kontakt-hover-card')).toBeInTheDocument();

      fireEvent.keyDown(document, { key: 'Escape' });
      await waitFor(() => expect(card()).not.toBeInTheDocument());
    } finally {
      matches.mockRestore();
    }
  });

  it('closes when the person disappears from the list (filter, search, delete)', async () => {
    const { rerender } = renderTable({ kontakte: [kontakt] });
    pointerOver(anchor('email'));
    await screen.findByTestId('kontakt-hover-card');

    rerender(
      <KontakteTable
        kontakte={[]}
        hatPersonen
        sortKey="name"
        sortDirection="asc"
        onSortChange={jest.fn()}
        canEdit
        canDelete
        onEdit={jest.fn()}
        onDelete={jest.fn()}
      />
    );

    await waitFor(() => expect(card()).not.toBeInTheDocument());
  });

  it('does not disturb the row click: clicking the card does not edit, clicking the row does', async () => {
    const onEdit = jest.fn();
    renderTable({ kontakte: [kontakt], onEdit });

    pointerOver(anchor('email'));
    fireEvent.click(await screen.findByTestId('kontakt-hover-card'));
    expect(onEdit).not.toHaveBeenCalled();

    fireEvent.click(anchor('name'));
    expect(onEdit).toHaveBeenCalledWith(expect.objectContaining({ id: '1' }));
  });

  it('does not animate with transform (no zoom/slide), only appears', async () => {
    renderTable({ kontakte: [kontakt] });

    pointerOver(anchor('email'));

    const content = (await screen.findByTestId('kontakt-hover-card')).parentElement!;
    expect(content).toHaveStyle({ animation: 'none' });
    expect(content.className).not.toMatch(/backdrop-blur|hover:scale/);
  });
});
