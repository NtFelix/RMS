import React from 'react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { FinanceTable, type FinanceSortKey, type SortDirection } from './finance-table';
import { FINANCE_TABLE_COLUMNS, FINANCE_TABLE_MIN_WIDTH, FINANCE_TABLE_WOHNUNG_SHARE } from './finance-table-columns';

// Alle Daten sind synthetisch.
jest.mock('@/hooks/use-toast', () => ({ toast: jest.fn(), useToast: () => ({ toast: jest.fn() }) }));
jest.mock('@/app/finanzen-actions', () => ({ toggleFinanceStatusAction: jest.fn() }));
jest.mock('@/components/finance/finance-context-menu', () => ({
  FinanceContextMenu: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

const finances = [
  { id: '1', name: 'Beispielmiete', betrag: 1000, ist_einnahmen: true, datum: '2023-01-05', wohnung_id: 'w1', Wohnungen: { name: 'Wohnung A' } },
  { id: '2', name: 'Beispielreparatur', betrag: 250.5, ist_einnahmen: false, datum: '2023-01-02', wohnung_id: 'w2', Wohnungen: { name: 'Wohnung B' }, dokument_id: 'd1' },
  { id: '3', name: 'Beispielgebühr', betrag: 40, ist_einnahmen: false, datum: '2023-02-01' },
];
const wohnungen = [{ id: 'w1', name: 'Wohnung A' }, { id: 'w2', name: 'Wohnung B' }];

const rowNames = () =>
  screen
    .getAllByRole('row')
    .slice(1)
    .map((row) => row.querySelector('[data-hover-anchor="name"]')?.textContent);

describe('FinanceTable', () => {
  it('sortiert ohne Vorgabe nach Datum absteigend und kennzeichnet die Spalte mit aria-sort', () => {
    render(<FinanceTable finances={finances} wohnungen={wohnungen} filter="Alle Transaktionen" searchQuery="" hasMore={false} />);

    expect(rowNames()).toEqual(['Beispielgebühr', 'Beispielmiete', 'Beispielreparatur']);
    expect(screen.getByRole('columnheader', { name: /Datum/ })).toHaveAttribute('aria-sort', 'descending');
    expect(screen.getByRole('columnheader', { name: /Bezeichnung/ })).not.toHaveAttribute('aria-sort');
  });

  it('ein Klick auf den Spaltenkopf schaltet die eigene Sortierung um', async () => {
    const user = userEvent.setup();
    render(<FinanceTable finances={finances} wohnungen={wohnungen} filter="Alle Transaktionen" searchQuery="" hasMore={false} />);

    await user.click(screen.getByRole('button', { name: /Bezeichnung/ }));
    expect(screen.getByRole('columnheader', { name: /Bezeichnung/ })).toHaveAttribute('aria-sort', 'ascending');
    expect(rowNames()).toEqual(['Beispielgebühr', 'Beispielmiete', 'Beispielreparatur']);

    await user.click(screen.getByRole('button', { name: /Bezeichnung/ }));
    expect(screen.getByRole('columnheader', { name: /Bezeichnung/ })).toHaveAttribute('aria-sort', 'descending');
    expect(rowNames()).toEqual(['Beispielreparatur', 'Beispielmiete', 'Beispielgebühr']);
  });

  it('gesteuerte Sortierung: zeigt den Zustand von außen und meldet Änderungen, ohne selbst umzuschalten', async () => {
    const user = userEvent.setup();
    const onSortChange = jest.fn<void, [FinanceSortKey, SortDirection]>();
    render(
      <FinanceTable
        finances={finances}
        wohnungen={wohnungen}
        filter="Alle Transaktionen"
        searchQuery=""
        hasMore={false}
        sortKey="betrag"
        sortDirection="asc"
        onSortChange={onSortChange}
      />
    );

    expect(rowNames()).toEqual(['Beispielgebühr', 'Beispielreparatur', 'Beispielmiete']);
    expect(screen.getByRole('columnheader', { name: /Betrag/ })).toHaveAttribute('aria-sort', 'ascending');

    // Gleiche Spalte: Richtung umkehren
    await user.click(screen.getByRole('button', { name: /Betrag/ }));
    expect(onSortChange).toHaveBeenLastCalledWith('betrag', 'desc');
    // Andere Spalte: aufsteigend beginnen
    await user.click(screen.getByRole('button', { name: /Wohnung/ }));
    expect(onSortChange).toHaveBeenLastCalledWith('wohnung', 'asc');

    // Der Zustand gehört der Seite: ohne neue Props ändert sich die Anzeige nicht
    expect(screen.getByRole('columnheader', { name: /Betrag/ })).toHaveAttribute('aria-sort', 'ascending');
  });

  it('Spaltenköpfe sind per Tastatur bedienbar', async () => {
    const user = userEvent.setup();
    const onSortChange = jest.fn();
    render(
      <FinanceTable finances={finances} wohnungen={wohnungen} filter="Alle Transaktionen" searchQuery="" hasMore={false}
        sortKey="datum" sortDirection="desc" onSortChange={onSortChange} />
    );

    screen.getByRole('button', { name: /Typ/ }).focus();
    await user.keyboard('{Enter}');

    expect(onSortChange).toHaveBeenCalledWith('typ', 'asc');

    // Leertaste sortiert genau einmal (keydown, damit die Seite nicht mitscrollt)
    onSortChange.mockClear();
    screen.getByRole('button', { name: /Betrag/ }).focus();
    await user.keyboard(' ');
    expect(onSortChange).toHaveBeenCalledTimes(1);
    expect(onSortChange).toHaveBeenCalledWith('betrag', 'asc');
  });

  it('die Checkbox sitzt in einem Flex-Wrapper und die Zellen sind einzeilig mit Ellipsis', () => {
    render(<FinanceTable finances={finances} wohnungen={wohnungen} filter="Alle Transaktionen" searchQuery="" hasMore={false} />);

    const checkbox = screen.getByRole('checkbox', { name: 'Transaktion Beispielmiete auswählen' });
    expect(checkbox.parentElement).toHaveClass('flex', 'items-center');
    expect(checkbox.closest('td')).not.toHaveClass('flex');

    const row = screen.getByText('Beispielmiete').closest('tr') as HTMLElement;
    const name = row.querySelector('[data-hover-anchor="name"]') as HTMLElement;
    expect(name).toHaveClass('truncate', 'min-w-0');
    // Avatar bleibt fest, nur der Text schrumpft
    expect(name.previousElementSibling).toHaveClass('shrink-0');
    expect(name.closest('td')).not.toHaveClass('flex');
    expect(row.querySelector('[data-hover-anchor="wohnung"]')).toHaveClass('truncate');
    // Datum und Betrag kürzen ebenfalls, statt die Spalte zu verbreitern
    const cells = Array.from((row as HTMLTableRowElement).cells);
    [3, 4].forEach((i) => expect(cells[i].firstElementChild).toHaveClass('truncate'));
    expect(screen.getByTitle('Dokument angehängt')).toBeInTheDocument();
  });

  it('formatiert das Datum deutsch, auch ohne Datum', () => {
    render(<FinanceTable finances={finances} wohnungen={wohnungen} filter="Alle Transaktionen" searchQuery="" hasMore={false} />);

    expect(screen.getByText('05.01.2023')).toBeInTheDocument();
    expect(screen.getByText('01.02.2023')).toBeInTheDocument();
  });

  it('öffnet eine Zeile mit Klick und mit Enter, aber nicht mit Enter in der Checkbox', async () => {
    const user = userEvent.setup();
    const onEdit = jest.fn();
    render(<FinanceTable finances={finances} wohnungen={wohnungen} filter="Alle Transaktionen" searchQuery="" hasMore={false} onEdit={onEdit} />);

    const row = screen.getByText('Beispielmiete').closest('tr') as HTMLElement;
    expect(row).toHaveAttribute('tabindex', '0');

    await user.click(row);
    expect(onEdit).toHaveBeenCalledTimes(1);

    row.focus();
    await user.keyboard('{Enter}');
    expect(onEdit).toHaveBeenCalledTimes(2);

    screen.getByRole('checkbox', { name: 'Transaktion Beispielmiete auswählen' }).focus();
    await user.keyboard('{Enter}');
    expect(onEdit).toHaveBeenCalledTimes(2);
  });

  it('ohne Berechtigung zum Bearbeiten ist die Zeile weder klickbar noch fokussierbar', async () => {
    const user = userEvent.setup();
    const onEdit = jest.fn();
    render(<FinanceTable finances={finances} wohnungen={wohnungen} filter="Alle Transaktionen" searchQuery="" hasMore={false} onEdit={onEdit} canEdit={false} />);

    const row = screen.getByText('Beispielmiete').closest('tr') as HTMLElement;
    expect(row).not.toHaveAttribute('tabindex');
    await user.click(row);
    expect(onEdit).not.toHaveBeenCalled();
  });

  it('wählt Zeilen über die Checkboxen und meldet die Auswahl', async () => {
    const user = userEvent.setup();
    const onSelectionChange = jest.fn();
    render(
      <FinanceTable finances={finances} wohnungen={wohnungen} filter="Alle Transaktionen" searchQuery="" hasMore={false}
        selectedFinances={new Set()} onSelectionChange={onSelectionChange} />
    );

    await user.click(screen.getByRole('checkbox', { name: 'Alle Transaktionen auswählen' }));
    expect(onSelectionChange).toHaveBeenLastCalledWith(new Set(['1', '2', '3']));
  });

  it('⋮ öffnet das Kontextmenü in jeder Zeile, auch in der letzten', async () => {
    const user = userEvent.setup();
    const onContextMenu = jest.fn();
    render(
      <div onContextMenu={(e) => onContextMenu((e.target as HTMLElement).dataset.financeId)}>
        <FinanceTable finances={finances} wohnungen={wohnungen} filter="Alle Transaktionen" searchQuery="" hasMore={false} />
      </div>
    );

    for (const button of screen.getAllByRole('button', { name: 'Mehr Optionen' })) await user.click(button);

    expect(onContextMenu.mock.calls.flat()).toEqual(['3', '1', '2']);
  });

  it('zeigt den Leerzustand ohne Transaktionen', () => {
    render(<FinanceTable finances={[]} wohnungen={wohnungen} filter="Alle Transaktionen" searchQuery="" hasMore={false} />);

    expect(screen.getByText('Keine Transaktionen gefunden')).toBeInTheDocument();
  });

  it('hat ein festes Spaltenraster: table-fixed mit Mindestbreite, Breiten nur im colgroup', () => {
    const { container } = render(<FinanceTable finances={finances} wohnungen={wohnungen} filter="Alle Transaktionen" searchQuery="" hasMore={false} />);

    const table = container.querySelector('table')!;
    expect(table).toHaveClass('table-fixed');
    expect(table).toHaveStyle({ minWidth: `${FINANCE_TABLE_MIN_WIDTH}px` });
    // Der Platz der Seite bei 1280 px Viewport (906 px) reicht ohne horizontales Scrollen
    expect(FINANCE_TABLE_MIN_WIDTH).toBeLessThanOrEqual(906);

    const cols = Array.from(container.querySelectorAll('colgroup > col')) as HTMLElement[];
    expect(cols.map((col) => col.style.width)).toEqual([
      `${FINANCE_TABLE_COLUMNS.select}px`,
      '', // Bezeichnung: Rest
      `${FINANCE_TABLE_WOHNUNG_SHARE}%`,
      `${FINANCE_TABLE_COLUMNS.datum}px`,
      `${FINANCE_TABLE_COLUMNS.betrag}px`,
      `${FINANCE_TABLE_COLUMNS.typ}px`,
      `${FINANCE_TABLE_COLUMNS.aktionen}px`,
    ]);
    // Genau eine <col> je Spalte
    expect(cols).toHaveLength(screen.getAllByRole('columnheader').length);
    expect(container.innerHTML).not.toMatch(/w-\[(250|130|80)px\]/);
    expect(container.innerHTML).not.toMatch(/max-w-\[(14|18)rem\]/);
  });

  it('die Platzhalterzeilen beim Filtern haben dasselbe Raster (sieben Zellen, Aktionen-Zelle mit md-Innenabständen)', () => {
    render(<FinanceTable finances={finances} wohnungen={wohnungen} filter="Alle Transaktionen" searchQuery="" hasMore={false} isFilterLoading />);

    const rows = screen.getAllByRole('row').slice(1);
    expect(rows).toHaveLength(10);
    rows.forEach((row) => {
      const cells = Array.from((row as HTMLTableRowElement).cells);
      expect(cells).toHaveLength(7);
      expect(cells[6]).toHaveClass('pl-0', 'pr-2', 'md:pl-0', 'md:pr-2');
    });
  });

  it('die Aktionen-Zelle setzt die Innenabstände auch für md (kein md:p-4-Überstimmen) und füllt die Spalte rechtsbündig', () => {
    render(<FinanceTable finances={finances} wohnungen={wohnungen} filter="Alle Transaktionen" searchQuery="" hasMore={false} />);

    const row = screen.getByText('Beispielmiete').closest('tr') as HTMLTableRowElement;
    const actionCell = row.cells[row.cells.length - 1];
    expect(actionCell).toHaveClass('pl-0', 'pr-2', 'md:pl-0', 'md:pr-2');
    expect(actionCell.firstElementChild).toHaveClass('ml-auto', 'flex', 'w-fit');
  });
});

// Hover-Karte: eine geteilte Karte, erst beim Hover/Fokus gemountet, nur an wirklich abgeschnittenen Zellen
describe('FinanceTable Hover-Karte', () => {
  const detailed = [
    {
      id: '1',
      name: 'Beispielhafte Jahresabrechnung der Gemeinschaftsflächen mit sehr langer Bezeichnung',
      betrag: 1234.5,
      ist_einnahmen: false,
      datum: '2024-03-01',
      wohnung_id: 'w1',
      Wohnungen: { name: 'Wohnung A' },
      notiz: 'Beispielnotiz zur Abrechnung',
      tags: ['Reinigung', 'Hausmeister'],
      dokument_id: 'd1',
    },
  ];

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

  const renderTable = (props: Partial<React.ComponentProps<typeof FinanceTable>> = {}) =>
    render(<FinanceTable finances={detailed} wohnungen={wohnungen} filter="Alle Transaktionen" searchQuery="" hasMore={false} {...props} />);
  const anchor = (key: string) => screen.getAllByRole('row')[1].querySelector(`[data-hover-anchor="${key}"]`) as HTMLElement;
  const pointerOver = (el: HTMLElement, pointerType = 'mouse') => {
    // jsdom kennt PointerEvent nicht überall: pointerType am Event setzen, wie ein Browser es liefert
    const event = new Event('pointerover', { bubbles: true });
    Object.defineProperty(event, 'pointerType', { value: pointerType });
    act(() => { el.dispatchEvent(event); });
  };
  const card = () => screen.queryByTestId('finance-hover-card');

  it('mountet nichts vor dem ersten Hover oder Fokus', () => {
    renderTable();

    expect(card()).not.toBeInTheDocument();
    expect(document.querySelector('[data-radix-popper-content-wrapper]')).not.toBeInTheDocument();
    expect(document.querySelector('span[aria-hidden="true"][style*="fixed"]')).not.toBeInTheDocument();
  });

  it('zeigt alle Angaben der Transaktion, wenn eine abgeschnittene Zelle gehovert wird', async () => {
    renderTable();

    pointerOver(anchor('name'));

    const content = await screen.findByTestId('finance-hover-card');
    expect(within(content).getByText(detailed[0].name)).toBeInTheDocument();
    expect(within(content).getByText('Ausgabe')).toBeInTheDocument();
    expect(within(content).getByText('Wohnung A')).toBeInTheDocument();
    expect(within(content).getByText('01.03.2024')).toBeInTheDocument();
    expect(within(content).getByText('Reinigung, Hausmeister')).toBeInTheDocument();
    expect(within(content).getByText('Beispielnotiz zur Abrechnung')).toBeInTheDocument();
    expect(within(content).getByText('angehängt')).toBeInTheDocument();
  });

  it('zeigt keine Karte an Zellen ohne Abschneiden', async () => {
    truncated = false;
    renderTable();

    pointerOver(anchor('name'));
    await new Promise((resolve) => setTimeout(resolve, 600));

    expect(card()).not.toBeInTheDocument();
  });

  it('zeigt keine Karte bei Touch-Eingabe (dort öffnet der Zeilentipp den Editor)', async () => {
    renderTable();

    pointerOver(anchor('name'), 'touch');
    await new Promise((resolve) => setTimeout(resolve, 600));

    expect(card()).not.toBeInTheDocument();
  });

  it('öffnet bei Tastaturfokus auf der Zeile und schließt mit Escape', async () => {
    const originalMatches = Element.prototype.matches;
    const matches = jest.spyOn(Element.prototype, 'matches').mockImplementation(function (this: Element, selector: string) {
      return selector === ':focus-visible' ? true : originalMatches.call(this, selector);
    });
    try {
      renderTable();

      act(() => { screen.getByRole('checkbox', { name: `Transaktion ${detailed[0].name} auswählen` }).focus(); });
      expect(await screen.findByTestId('finance-hover-card')).toBeInTheDocument();

      fireEvent.keyDown(document, { key: 'Escape' });
      await waitFor(() => expect(card()).not.toBeInTheDocument());
    } finally {
      matches.mockRestore();
    }
  });

  it('stört den Zeilenklick nicht: Klick auf die Karte bearbeitet nicht, Klick auf die Zeile schon', async () => {
    const onEdit = jest.fn();
    const parentClick = jest.fn();
    render(
      <div onClick={parentClick}>
        <FinanceTable finances={detailed} wohnungen={wohnungen} filter="Alle Transaktionen" searchQuery="" hasMore={false} onEdit={onEdit} />
      </div>
    );

    pointerOver(anchor('name'));
    fireEvent.click(await screen.findByTestId('finance-hover-card'));
    expect(onEdit).not.toHaveBeenCalled();
    // Das Klicken in die Karte darf auch umgebende klickbare Elemente nicht erreichen (Portal bubbelt im React-Baum)
    expect(parentClick).not.toHaveBeenCalled();

    fireEvent.click(anchor('name'));
    expect(onEdit).toHaveBeenCalledWith(expect.objectContaining({ id: '1' }));
  });

  it('animiert nicht mit Transform (kein Zoom/Slide), sie erscheint nur', async () => {
    renderTable();

    pointerOver(anchor('name'));

    const content = (await screen.findByTestId('finance-hover-card')).parentElement!;
    expect(content).toHaveStyle({ animation: 'none' });
    expect(content.className).not.toMatch(/backdrop-blur|hover:scale/);
  });
});
