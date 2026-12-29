import React from 'react';
import { renderToString } from 'react-dom/server';
import { render, screen, fireEvent, waitFor, act, within } from '@testing-library/react';
import { OrganisationAuditLogTab } from './organisation-audit-log-tab';
import { getAuditLogsAction, getAuditLogDetailsAction } from '@/app/organisation-actions';
import { AUDIT_LOG_TABLE_COLUMNS, AUDIT_LOG_TABLE_MIN_WIDTH, AUDIT_LOG_TABLE_USER_MIN } from './audit-log-table-columns';

jest.mock('@/app/organisation-actions', () => ({
  getAuditLogsAction: jest.fn(),
  getAuditLogDetailsAction: jest.fn(),
}));

jest.mock('@/hooks/use-toast', () => ({
  toast: jest.fn(),
}));

const DAY_MS = 24 * 60 * 60 * 1000;

function logAt(daysAgo: number) {
  return {
    id: 'log-1',
    organisation_id: 'org-1',
    tabellenname: 'Haeuser',
    datensatz_id: 'datensatz-1',
    aktion: 'UPDATE',
    geaendert_von: null,
    geaendert_von_name: 'Beispiel Person',
    geaendert_von_email: null,
    geaendert_am: new Date(Date.now() - daysAgo * DAY_MS).toISOString(),
  };
}

// Die Liste zeigt standardmäßig nur die letzten 7 Tage; das Alter des Detaileintrags wird getrennt gesteuert.
async function openDetails(detail: ReturnType<typeof logAt> & { alte_daten: unknown; neue_daten: unknown }) {
  (getAuditLogsAction as jest.Mock).mockResolvedValue({ success: true, data: [logAt(1)] });
  (getAuditLogDetailsAction as jest.Mock).mockResolvedValue({ success: true, data: detail });

  render(<OrganisationAuditLogTab />);
  fireEvent.click(await screen.findByText('Häuser'));
  await waitFor(() => expect(getAuditLogDetailsAction).toHaveBeenCalledWith('log-1'));
}

describe('OrganisationAuditLogTab Detailansicht', () => {
  // Kein eingefrorenes Datum: Die Einträge liegen relativ zu jetzt, und der Zeitraumfilter der Liste liest die echte Uhr
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('zeigt bei einem alten Eintrag ohne Payloads den Aufbewahrungshinweis statt "Keine Feldänderungen"', async () => {
    await openDetails({ ...logAt(45), alte_daten: null, neue_daten: null });

    expect(await screen.findByText(/nach 30 Tagen aus Datenschutzgründen entfernt/)).toBeInTheDocument();
    expect(screen.queryByText('Keine Feldänderungen vorhanden.')).not.toBeInTheDocument();
  });

  it('zeigt bei einem jungen Eintrag ohne Payloads weiterhin "Keine Feldänderungen"', async () => {
    await openDetails({ ...logAt(2), alte_daten: null, neue_daten: null });

    expect(await screen.findByText('Keine Feldänderungen vorhanden.')).toBeInTheDocument();
    expect(screen.queryByText(/aus Datenschutzgründen entfernt/)).not.toBeInTheDocument();
  });

  it('benennt Zimmer und Zimmerzuordnungen samt Feldern statt der technischen Namen (GH-33)', async () => {
    const zimmer = { ...logAt(1), tabellenname: 'Wohnungen_Zimmer' };
    const zuordnung = { ...logAt(1), id: 'log-2', tabellenname: 'Wohnungen_Zimmer_Zuordnungen' };
    (getAuditLogsAction as jest.Mock).mockResolvedValue({ success: true, data: [zimmer, zuordnung] });
    (getAuditLogDetailsAction as jest.Mock).mockResolvedValue({
      success: true,
      data: { ...zimmer, alte_daten: { flaeche: 12, typ: 'einzeln' }, neue_daten: { flaeche: 14, typ: 'gemeinschaft' } },
    });

    render(<OrganisationAuditLogTab />);
    expect(await screen.findByText('Zimmerzuordnungen')).toBeInTheDocument();
    expect(screen.queryByText(/Wohnungen_Zimmer/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByText('Zimmer'));

    expect(await screen.findByText('Fläche (m²)')).toBeInTheDocument();
    expect(screen.getByText('Typ')).toBeInTheDocument();
  });

  it('zeigt im Leerzustand den Hinweis auf die 90-Tage-Löschung', async () => {
    (getAuditLogsAction as jest.Mock).mockResolvedValue({ success: true, data: [] });

    render(<OrganisationAuditLogTab />);
    expect(await screen.findByText(/Einträge werden nach 90 Tagen gelöscht/)).toBeInTheDocument();
  });
});

describe('OrganisationAuditLogTab Tabelle im neuen Layout', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (getAuditLogsAction as jest.Mock).mockResolvedValue({ success: true, data: [logAt(1)] });
  });

  it('öffnet die Details auch per Tastatur auf der fokussierten Zeile', async () => {
    (getAuditLogDetailsAction as jest.Mock).mockResolvedValue({
      success: true,
      data: { ...logAt(1), alte_daten: null, neue_daten: null },
    });
    render(<OrganisationAuditLogTab />);

    const row = (await screen.findByText('Häuser')).closest('tr') as HTMLElement;
    expect(row).toHaveAttribute('tabindex', '0');
    fireEvent.keyDown(row, { key: 'Enter' });

    await waitFor(() => expect(getAuditLogDetailsAction).toHaveBeenCalledWith('log-1'));
  });

  it('zeigt die Auswahl als Pille mit Export und Kopieren statt in der Tabellenkopfzeile', async () => {
    render(<OrganisationAuditLogTab />);
    await screen.findByText('Häuser');

    expect(screen.queryByRole('toolbar', { name: 'Aktionen für die Auswahl' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('checkbox', { name: 'Zeile auswählen: Häuser' }));

    const pill = screen.getByRole('toolbar', { name: 'Aktionen für die Auswahl' });
    expect(pill).toHaveTextContent('1 Eintrag ausgewählt');
    expect(screen.getByRole('button', { name: 'Export' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Kopieren' })).toBeInTheDocument();
    // Klick auf die Checkbox öffnet nicht zusätzlich die Details
    expect(getAuditLogDetailsAction).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Auswahl aufheben' }));
    expect(screen.queryByRole('toolbar', { name: 'Aktionen für die Auswahl' })).not.toBeInTheDocument();
  });
});

// Festes Spaltenraster: table-fixed + <colgroup> aus audit-log-table-columns, der Inhalt bestimmt keine Breite
describe('OrganisationAuditLogTab Spaltenraster', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (getAuditLogsAction as jest.Mock).mockResolvedValue({ success: true, data: [logAt(1)] });
  });

  it('rendert ein table-fixed-Raster mit den Spaltenkonstanten und der Mindestbreite', async () => {
    const { container } = render(<OrganisationAuditLogTab />);
    await screen.findByText('Häuser');

    const table = container.querySelector('table') as HTMLElement;
    expect(table).toHaveClass('table-fixed');
    expect(table.style.minWidth).toBe(`${AUDIT_LOG_TABLE_MIN_WIDTH}px`);

    const cols = Array.from(container.querySelectorAll('colgroup > col')) as HTMLElement[];
    expect(cols.map((col) => col.style.width)).toEqual([
      `${AUDIT_LOG_TABLE_COLUMNS.select}px`,
      `${AUDIT_LOG_TABLE_COLUMNS.zeitpunkt}px`,
      `${AUDIT_LOG_TABLE_COLUMNS.datenbereich}px`,
      `${AUDIT_LOG_TABLE_COLUMNS.aktion}px`,
      '', // Geändert von: Rest
      `${AUDIT_LOG_TABLE_COLUMNS.aktionen}px`,
    ]);
    expect(cols[4].style.minWidth).toBe(`${AUDIT_LOG_TABLE_USER_MIN}px`);
    // Breiten stehen nur im colgroup, nicht mehr als Klassen an Kopf- oder Datenzellen
    expect(container.innerHTML).not.toMatch(/w-\[(150|160|130|80)px\]|max-w-\[280px\]/);
  });

  it('zeigt Datenbereich und Geändert-von einzeilig mit Ellipsis', async () => {
    (getAuditLogsAction as jest.Mock).mockResolvedValue({
      success: true,
      data: [{ ...logAt(1), geaendert_von_email: 'person@example.test' }],
    });
    render(<OrganisationAuditLogTab />);
    const row = (await screen.findByText('Häuser')).closest('tr') as HTMLTableRowElement;

    const anchors = Array.from(row.querySelectorAll('[data-hover-anchor]'));
    expect(anchors.map((a) => a.getAttribute('data-hover-anchor'))).toEqual(['bereich', 'user', 'user']);
    anchors.forEach((a) => expect(a).toHaveClass('truncate', 'min-w-0'));
    // Kein whitespace-nowrap an den Textspannen: das Kürzen übernimmt truncate
    anchors.forEach((a) => expect(a.className).not.toContain('whitespace-nowrap'));
  });

  // TableCell setzt ab md `md:p-4`: ohne md:-Varianten würden py-0/px-3 ab md überstimmt (Zeilen höher als der Platzhalter)
  it('setzt die Zellabstände auch ab md explizit (kein md:p-4-Override) und hält die Zeilenhöhe', async () => {
    const { container } = render(<OrganisationAuditLogTab />);
    const row = (await screen.findByText('Häuser')).closest('tr') as HTMLTableRowElement;

    expect(row).toHaveClass('h-12');
    Array.from(row.cells).forEach((cell) => {
      expect(cell.className).toMatch(/md:py-0/);
      expect(cell.className).toMatch(/md:p[xl]-/);
    });
    const actions = row.cells[5];
    expect(actions.className).toMatch(/md:pl-0/);
    expect(actions.className).toMatch(/md:pr-2/);
    Array.from(container.querySelectorAll('thead th')).forEach((th) => expect(th.className).toMatch(/md:p[xl]-/));
  });

  // Server und erster Client-Render müssen übereinstimmen: ohne Daten steht auch serverseitig der Platzhalter
  it('rendert serverseitig Platzhalterzeilen und nicht den Leerzustand', () => {
    (getAuditLogsAction as jest.Mock).mockReturnValue(new Promise(() => {}));
    const html = renderToString(<OrganisationAuditLogTab />);

    expect(html).not.toContain('Keine Logs gefunden');
    expect((html.match(/<tr /g) ?? []).length).toBe(1 + 12);
  });

  it('zeigt vor der ersten Antwort Platzhalterzeilen statt "Keine Logs gefunden"', async () => {
    let resolve!: (value: unknown) => void;
    (getAuditLogsAction as jest.Mock).mockReturnValue(new Promise((r) => { resolve = r; }));
    const { container } = render(<OrganisationAuditLogTab />);

    expect(container.querySelectorAll('tbody tr')).toHaveLength(12);
    expect(screen.queryByText('Keine Logs gefunden.')).not.toBeInTheDocument();

    await act(async () => { resolve({ success: true, data: [] }); });
    expect(await screen.findByText('Keine Logs gefunden.')).toBeInTheDocument();
  });
});

// Hover-Karte: eine geteilte Karte, erst beim Hover/Fokus gemountet, nur an wirklich abgeschnittenen Zellen
describe('OrganisationAuditLogTab Hover-Karte', () => {
  const log = {
    ...logAt(1),
    tabellenname: 'Organisation_Mitglieder_Overrides',
    geaendert_von_name: 'Beispiel Person mit einem sehr langen Anzeigenamen',
    geaendert_von_email: 'beispiel.person@sehr-lange-domain.example',
  };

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
    jest.clearAllMocks();
    truncated = true;
    (getAuditLogsAction as jest.Mock).mockResolvedValue({ success: true, data: [log] });
  });

  const renderTab = async () => {
    render(<OrganisationAuditLogTab />);
    await screen.findByText('Mitarbeiter-Abweichungen');
  };
  const anchor = (key: string) => screen.getAllByRole('row')[1].querySelector(`[data-hover-anchor="${key}"]`) as HTMLElement;
  const pointerOver = (el: HTMLElement, pointerType = 'mouse') => {
    // jsdom kennt PointerEvent nicht überall: pointerType am Event setzen, wie ein Browser es liefert
    const event = new Event('pointerover', { bubbles: true });
    Object.defineProperty(event, 'pointerType', { value: pointerType });
    act(() => { el.dispatchEvent(event); });
  };
  const card = () => screen.queryByTestId('audit-log-hover-card');
  // Wartet länger als die Öffnungsverzögerung (350 ms) und lässt React die Zustandsänderung dabei verarbeiten: ohne act()
  // würde ein fälschlich geöffneter Zustand nicht gerendert und die "keine Karte"-Tests wären wirkungslos
  const settle = () => act(async () => { await new Promise((resolve) => setTimeout(resolve, 600)); });

  it('mountet nichts vor dem ersten Hover oder Fokus', async () => {
    await renderTab();

    expect(card()).not.toBeInTheDocument();
    expect(document.querySelector('[data-radix-popper-content-wrapper]')).not.toBeInTheDocument();
    expect(document.querySelector('span[aria-hidden="true"][style*="fixed"]')).not.toBeInTheDocument();
  });

  it('zeigt alle Angaben des Eintrags, wenn eine abgeschnittene Zelle gehovert wird', async () => {
    await renderTab();

    pointerOver(anchor('user'));

    const content = await screen.findByTestId('audit-log-hover-card');
    expect(within(content).getByText('Bearbeitet')).toBeInTheDocument();
    expect(within(content).getByText('Mitarbeiter-Abweichungen')).toBeInTheDocument();
    expect(within(content).getByText(log.geaendert_von_name)).toBeInTheDocument();
    expect(within(content).getByText(log.geaendert_von_email)).toBeInTheDocument();
    expect(within(content).getByText(log.datensatz_id)).toBeInTheDocument();
  });

  it('zeigt keine Karte an Zellen, die nicht abgeschnitten sind', async () => {
    truncated = false;
    await renderTab();

    pointerOver(anchor('bereich'));
    await settle();

    expect(card()).not.toBeInTheDocument();
  });

  it('zeigt keine Karte bei Touch-Eingabe (dort öffnet der Zeilentipp die Details)', async () => {
    await renderTab();

    pointerOver(anchor('user'), 'touch');
    await settle();

    expect(card()).not.toBeInTheDocument();
  });

  it('öffnet bei Tastaturfokus auf die Zeile und schließt mit Escape', async () => {
    const originalMatches = Element.prototype.matches;
    const matches = jest.spyOn(Element.prototype, 'matches').mockImplementation(function (this: Element, selector: string) {
      return selector === ':focus-visible' ? true : originalMatches.call(this, selector);
    });
    try {
      await renderTab();

      act(() => { screen.getAllByRole('row')[1].focus(); });
      expect(await screen.findByTestId('audit-log-hover-card')).toBeInTheDocument();

      fireEvent.keyDown(document, { key: 'Escape' });
      await waitFor(() => expect(card()).not.toBeInTheDocument());
    } finally {
      matches.mockRestore();
    }
  });

  it('öffnet nicht bei Fokus per Maus (nur bei Tastaturfokus, :focus-visible)', async () => {
    const originalMatches = Element.prototype.matches;
    const matches = jest.spyOn(Element.prototype, 'matches').mockImplementation(function (this: Element, selector: string) {
      return selector === ':focus-visible' ? false : originalMatches.call(this, selector);
    });
    try {
      await renderTab();

      act(() => { screen.getAllByRole('row')[1].focus(); });
      await settle();

      expect(card()).not.toBeInTheDocument();
    } finally {
      matches.mockRestore();
    }
  });

  it('stört den Zeilenklick nicht: Klick auf die Karte öffnet keine Details, Klick auf die Zeile schon', async () => {
    (getAuditLogDetailsAction as jest.Mock).mockResolvedValue({ success: true, data: { ...log, alte_daten: null, neue_daten: null } });
    await renderTab();

    pointerOver(anchor('user'));
    fireEvent.click(await screen.findByTestId('audit-log-hover-card'));
    expect(getAuditLogDetailsAction).not.toHaveBeenCalled();

    fireEvent.click(anchor('bereich'));
    await waitFor(() => expect(getAuditLogDetailsAction).toHaveBeenCalledWith('log-1'));
  });

  it('erscheint ohne Transform-Animation (kein Zoom/Slide), nur ein- und ausgeblendet', async () => {
    await renderTab();

    pointerOver(anchor('user'));

    const content = (await screen.findByTestId('audit-log-hover-card')).parentElement!;
    expect(content).toHaveStyle({ animation: 'none' });
    expect(content.className).not.toMatch(/backdrop-blur|hover:scale/);
  });
});
