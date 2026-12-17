import React from 'react';
import { render, screen, fireEvent, within, act, waitFor } from '@testing-library/react';
import { TenantTable } from './tenant-table';
import type { TenantSortKey, SortDirection } from './tenant-table';
import { TENANT_TABLE_COLUMNS, TENANT_TABLE_MIN_WIDTH, TENANT_TABLE_NAME_SHARE } from './tenant-table-columns';
import { Tenant } from '@/types/Tenant';

// Mock next/navigation
jest.mock('next/navigation', () => ({
  useRouter: () => ({
    refresh: jest.fn(),
  }),
}));

// Mock useModalStore
const mockOpenApplicantScoreModal = jest.fn();
const mockOpenMailPreviewModal = jest.fn();
const mockOeffneKaution = jest.fn();

// Der Kautionseinstieg läuft über den Hook (Auswahl bei mehreren Kautionen); hier nur der Aufruf.
jest.mock('@/hooks/use-kaution-oeffnen', () => ({
  useKautionOeffnen: () => mockOeffneKaution,
}));

jest.mock('@/hooks/use-modal-store', () => ({
  useModalStore: Object.assign(
    () => ({
      openApplicantScoreModal: mockOpenApplicantScoreModal,
      openMailPreviewModal: mockOpenMailPreviewModal,
    }),
    {
      getState: () => ({}),
    }
  ),
}));

describe('TenantTable Filtering', () => {
  const mockWohnungen = [
    { id: 'w1', name: 'Apartment 1' },
    { id: 'w2', name: 'Apartment 2' },
    { id: 'w3', name: 'Apartment 3' },
  ];

  const now = new Date();
  const todayStr = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0')
  ].join('-');

  const tomorrow = new Date(now);
  tomorrow.setDate(now.getDate() + 1);
  const tomorrowStr = [
    tomorrow.getFullYear(),
    String(tomorrow.getMonth() + 1).padStart(2, '0'),
    String(tomorrow.getDate()).padStart(2, '0')
  ].join('-');

  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const yesterdayStr = [
    yesterday.getFullYear(),
    String(yesterday.getMonth() + 1).padStart(2, '0'),
    String(yesterday.getDate()).padStart(2, '0')
  ].join('-');

  const mockTenants: Tenant[] = [
    {
      id: '1',
      name: 'Active Tenant',
      wohnung_id: 'w1',
      einzug: '2023-01-01',
      auszug: undefined,
    },
    {
      id: '2',
      name: 'Future Move-out Tenant',
      wohnung_id: 'w2',
      einzug: '2023-01-01',
      auszug: tomorrowStr,
    },
    {
      id: '3',
      name: 'Past Move-out Tenant',
      wohnung_id: 'w3',
      einzug: '2022-01-01',
      auszug: yesterdayStr,
    },
    {
      id: '4',
      name: 'Today Move-out Tenant',
      wohnung_id: 'w1',
      einzug: '2023-01-01',
      auszug: todayStr,
    },
  ];

  it('shows only tenants without auszug date OR with future auszug date when filter is "current"', () => {
    render(
      <TenantTable
        tenants={mockTenants}
        wohnungen={mockWohnungen}
        filter="current"
        searchQuery=""
      />
    );

    expect(screen.getByText('Active Tenant')).toBeInTheDocument();

    // Future move-out tenant should be visible in current filter
    expect(screen.getByText('Future Move-out Tenant')).toBeInTheDocument();

    // Past move-out tenant should NOT be visible
    expect(screen.queryByText('Past Move-out Tenant')).not.toBeInTheDocument();

    // Today move-out tenant should NOT be visible (they moved out today)
    expect(screen.queryByText('Today Move-out Tenant')).not.toBeInTheDocument();
  });

  it('shows only tenants with past or today auszug date when filter is "previous"', () => {
    render(
      <TenantTable
        tenants={mockTenants}
        wohnungen={mockWohnungen}
        filter="previous"
        searchQuery=""
      />
    );

    expect(screen.queryByText('Active Tenant')).not.toBeInTheDocument();
    expect(screen.queryByText('Future Move-out Tenant')).not.toBeInTheDocument();
    expect(screen.getByText('Past Move-out Tenant')).toBeInTheDocument();
    expect(screen.getByText('Today Move-out Tenant')).toBeInTheDocument();
  });
  it('drops tenants from the selection once the filter hides them, so bulk delete and export only hit visible rows', () => {
    const onSelectionChange = jest.fn();
    const props = { tenants: mockTenants, wohnungen: mockWohnungen, searchQuery: '', selectedTenants: new Set(['1', '3']), onSelectionChange };
    const { rerender } = render(<TenantTable filter="all" {...props} />);
    expect(onSelectionChange).not.toHaveBeenCalled();

    rerender(<TenantTable filter="current" {...props} />); // '3' ist ausgezogen

    expect(onSelectionChange).toHaveBeenLastCalledWith(new Set(['1']));
  });
});

// Kautionsmanagement (GH-6): Der Button "Kaution" hängt am Modulrecht `kautionen: ansehen` (nicht mehr am
// Mieter-Bearbeitungsrecht) und übergibt dem Dialog nur noch den Mieter, keine Kautionsdaten.
describe('TenantTable Kaution (GH-6)', () => {
  const wohnungen = [{ id: 'w1', name: 'Apartment 1' }];
  const tenants: Tenant[] = [
    {
      id: '1',
      name: 'Active Tenant',
      wohnung_id: 'w1',
      einzug: '2023-01-01',
      auszug: undefined,
      // Altfeld (Kompat-Form aus get_mieter_details_overview): darf nicht an den Store weitergereicht werden.
      kaution: {
        amount: 1500,
        paymentDate: '2023-01-01',
        status: 'Erhalten',
        createdAt: '2023-01-01T00:00:00.000Z',
        updatedAt: '2023-01-01T00:00:00.000Z',
      },
    },
  ];

  beforeEach(() => {
    mockOeffneKaution.mockClear();
  });

  it('shows no Kaution button without the module right (default)', () => {
    render(<TenantTable tenants={tenants} wohnungen={wohnungen} filter="all" searchQuery="" />);

    expect(screen.queryByRole('button', { name: 'Kaution' })).not.toBeInTheDocument();
  });

  it('shows no Kaution button without the module right even if the user may edit tenants', () => {
    render(<TenantTable tenants={tenants} wohnungen={wohnungen} filter="all" searchQuery="" canEdit canViewKautionen={false} />);

    expect(screen.queryByRole('button', { name: 'Kaution' })).not.toBeInTheDocument();
  });

  it('shows the Kaution button with the module right, also for users who may not edit tenants', () => {
    render(<TenantTable tenants={tenants} wohnungen={wohnungen} filter="all" searchQuery="" canEdit={false} canViewKautionen />);

    const button = screen.getByRole('button', { name: 'Kaution' });
    expect(button).toBeEnabled();
  });

  it('opens the deposit dialog with the tenant only (no deposit data from the list)', () => {
    render(<TenantTable tenants={tenants} wohnungen={wohnungen} filter="all" searchQuery="" canViewKautionen />);

    fireEvent.click(screen.getByRole('button', { name: 'Kaution' }));

    expect(mockOeffneKaution).toHaveBeenCalledTimes(1);
    // exakt ein Argument: kein zweiter Parameter mit Kautionsdaten
    expect(mockOeffneKaution).toHaveBeenCalledWith({ id: '1', name: 'Active Tenant', wohnung_id: 'w1' });
  });
});

// Kopfzeile und Sortierung im Stil der Rail-Layout-Tabellen (wie die Häuser-Tabelle)
describe('TenantTable header and sorting', () => {
  const wohnungen = [{ id: 'w1', name: 'Apartment 1' }];
  const tenants: Tenant[] = [
    { id: '1', name: 'Berta', email: 'b@example.com', wohnung_id: 'w1', einzug: '2023-01-01' },
    { id: '2', name: 'Anton', email: 'z@example.com', wohnung_id: 'w1', einzug: '2023-01-01' },
    { id: '3', name: 'Clara', email: 'a@example.com', wohnung_id: 'w1', einzug: '2023-01-01' },
  ];

  const names = () =>
    screen
      .getAllByRole('row')
      .slice(1)
      .map((row) => within(row).getByRole('checkbox').getAttribute('aria-label')?.replace(/^Mieter (.*) auswählen$/, '$1'));
  const headerButton = (name: RegExp) => within(screen.getByRole('columnheader', { name })).getByRole('button');

  const renderTable = (props: Partial<React.ComponentProps<typeof TenantTable>> = {}) =>
    render(<TenantTable tenants={tenants} wohnungen={wohnungen} filter="all" searchQuery="" {...props} />);

  it('renders the header row without background, with a stronger bottom border', () => {
    renderTable();

    const headerRow = screen.getAllByRole('row')[0];
    expect(headerRow).toHaveClass('border-b', 'border-foreground/15');
    expect(headerRow.className).not.toMatch(/bg-gray-50|22272e|hover:scale/);
  });

  it('styles the column labels as semibold 13px foreground text without wrapping', () => {
    renderTable();

    const cell = screen.getByRole('columnheader', { name: /Name/ });
    expect(cell).toHaveClass('whitespace-nowrap', 'text-[13px]', 'font-semibold', 'text-foreground');
    expect(cell.querySelector('svg')).toHaveClass('size-3.5', 'text-muted-foreground');
  });

  it('shows the sort hint only on hover or focus of inactive columns and keeps the active arrow visible', () => {
    renderTable();

    const inactiveIcons = within(screen.getByRole('columnheader', { name: /E-Mail/ })).getAllByRole('button')[0].querySelectorAll('svg');
    expect(inactiveIcons[inactiveIcons.length - 1]).toHaveClass('opacity-0', 'group-hover/header:opacity-100', 'group-focus-within/header:opacity-100');

    const activeIcons = headerButton(/Name/).querySelectorAll('svg');
    expect(activeIcons[activeIcons.length - 1]).not.toHaveClass('opacity-0');
  });

  it('announces the active sort with aria-sort', () => {
    renderTable();

    expect(screen.getByRole('columnheader', { name: /Name/ })).toHaveAttribute('aria-sort', 'ascending');
    expect(screen.getByRole('columnheader', { name: /E-Mail/ })).not.toHaveAttribute('aria-sort');
  });

  it('wraps the row checkboxes so they are vertically centred', () => {
    renderTable();

    const checkbox = screen.getByRole('checkbox', { name: 'Mieter Anton auswählen' });
    expect(checkbox.parentElement).toHaveClass('flex', 'items-center');
  });

  it('sorts itself when uncontrolled (name ascending, toggling on click)', () => {
    renderTable();
    expect(names()).toEqual(['Anton', 'Berta', 'Clara']);

    fireEvent.click(headerButton(/Name/));
    expect(names()).toEqual(['Clara', 'Berta', 'Anton']);
    expect(screen.getByRole('columnheader', { name: /Name/ })).toHaveAttribute('aria-sort', 'descending');

    fireEvent.click(headerButton(/E-Mail/));
    expect(names()).toEqual(['Clara', 'Berta', 'Anton']);
    expect(screen.getByRole('columnheader', { name: /E-Mail/ })).toHaveAttribute('aria-sort', 'ascending');
  });

  describe('controlled sorting', () => {
    it('shows the given sort and does not sort on its own when the header is clicked', () => {
      const onSortChange = jest.fn();
      renderTable({ sortKey: 'email', sortDirection: 'desc', onSortChange });

      expect(names()).toEqual(['Anton', 'Berta', 'Clara']);
      expect(screen.getByRole('columnheader', { name: /E-Mail/ })).toHaveAttribute('aria-sort', 'descending');

      fireEvent.click(headerButton(/Name/));
      expect(onSortChange).toHaveBeenCalledWith('name', 'asc');
      // Zeilenreihenfolge ändert nur der Aufrufer
      expect(names()).toEqual(['Anton', 'Berta', 'Clara']);
    });

    it('toggles the direction of the active column', () => {
      const onSortChange = jest.fn<void, [TenantSortKey, SortDirection]>();
      renderTable({ sortKey: 'name', sortDirection: 'asc', onSortChange });

      fireEvent.click(headerButton(/Name/));
      expect(onSortChange).toHaveBeenLastCalledWith('name', 'desc');
    });

    it('follows the props when the parent changes them', () => {
      const { rerender } = renderTable({ sortKey: 'name', sortDirection: 'asc', onSortChange: jest.fn() });
      expect(names()).toEqual(['Anton', 'Berta', 'Clara']);

      rerender(<TenantTable tenants={tenants} wohnungen={wohnungen} filter="all" searchQuery="" sortKey="email" sortDirection="asc" onSortChange={jest.fn()} />);
      expect(names()).toEqual(['Clara', 'Berta', 'Anton']);
    });

    it('stays uncontrolled unless all three props are given', () => {
      renderTable({ sortKey: 'email', sortDirection: 'desc' });

      // Ohne onSortChange gilt der interne Zustand (Name aufsteigend)
      expect(names()).toEqual(['Anton', 'Berta', 'Clara']);
      expect(screen.getByRole('columnheader', { name: /Name/ })).toHaveAttribute('aria-sort', 'ascending');
    });
  });
});

// Stabile Spaltenverteilung: table-fixed mit festem Raster, das in allen Ansichten gleich ist; Texte einzeilig mit Ellipsis
describe('TenantTable column layout', () => {
  const wohnungen = [{ id: 'w1', name: 'Dachgeschoss Mitte Maisonette (5 Zimmer, Einbauküche, zwei Balkone, Aufzug)' }];
  const tenants: Tenant[] = [
    {
      id: '1',
      name: 'Maximilian-Alexander Friedrich-Wilhelm Hohenzollern-Sigmaringen',
      email: 'maximilian-alexander.hohenzollern-sigmaringen@sehr-lange-domain.example',
      telefonnummer: '+49 (0) 172 1234567 Durchwahl 4711',
      wohnung_id: 'w1',
      einzug: '2024-03-01',
      nebenkosten: [
        { id: 'n1', amount: '100', date: '2025-01-01' },
        { id: 'n2', amount: '110', date: '2025-04-01' },
        { id: 'n3', amount: '120', date: '2025-07-01' },
        { id: 'n4', amount: '130', date: '2025-10-01' },
      ],
    },
  ];

  const renderTable = (props: Partial<React.ComponentProps<typeof TenantTable>> = {}) =>
    render(<TenantTable tenants={tenants} wohnungen={wohnungen} filter="all" searchQuery="" {...props} />);
  const colgroupHtml = (container: HTMLElement) => container.querySelector('colgroup')?.outerHTML;

  it('lays the table out fixed, with a minimum width so it only scrolls on really narrow containers', () => {
    const { container } = renderTable();

    const table = container.querySelector('table')!;
    expect(table).toHaveClass('table-fixed');
    expect(table).toHaveStyle({ minWidth: `${TENANT_TABLE_MIN_WIDTH}px` });
    // Der Platz der Seite bei 1280 px Viewport (906 px) reicht ohne horizontales Scrollen
    expect(TENANT_TABLE_MIN_WIDTH).toBeLessThanOrEqual(906);
  });

  it('defines every column width in a colgroup: fixed px, a share for the name, the rest split between e-mail and flat', () => {
    const { container } = renderTable();

    const cols = Array.from(container.querySelectorAll('colgroup > col')) as HTMLElement[];
    expect(cols.map((col) => col.style.width)).toEqual([
      `${TENANT_TABLE_COLUMNS.select}px`,
      `${TENANT_TABLE_NAME_SHARE}%`,
      '', // E-Mail: Rest
      `${TENANT_TABLE_COLUMNS.telefon}px`,
      '', // Wohnung: Rest
      `${TENANT_TABLE_COLUMNS.nebenkosten}px`,
      `${TENANT_TABLE_COLUMNS.aktionen}px`,
    ]);
    // Die Spalte Aktionen hat eine feste Breite: auch mit Kaution-Button/AI-Datenblatt verbreitert sie sich nicht
    expect(TENANT_TABLE_COLUMNS.aktionen).toBeGreaterThanOrEqual(120);
    // Breiten stehen nur im colgroup, nicht mehr als Klassen an Kopf- oder Datenzellen
    expect(container.innerHTML).not.toMatch(/w-\[(250|130|80)px\]/);
  });

  it('keeps the same column grid in tenant and applicant mode and with or without the Kaution button', () => {
    const grids = [
      renderTable({ mode: 'tenants' }),
      renderTable({ mode: 'applicants' }),
      renderTable({ mode: 'tenants', canViewKautionen: true }),
      renderTable({ mode: 'tenants', canViewKautionen: false, canEdit: false }),
    ].map(({ container }) => colgroupHtml(container));

    expect(grids[0]).toBeTruthy();
    grids.forEach((grid) => expect(grid).toBe(grids[0]));
  });

  it('shows the text cells on one line with an ellipsis instead of wrapping or widening the column', () => {
    renderTable();

    const row = screen.getAllByRole('row')[1];
    ['name', 'email', 'telefon', 'wohnung', 'nebenkosten'].forEach((key) => {
      const anchor = row.querySelector(`[data-hover-anchor="${key}"]`);
      expect(anchor).toBeInTheDocument();
      expect(anchor).toHaveClass('truncate');
    });
    // Name: Avatar bleibt fest, nur der Text schrumpft
    const name = row.querySelector('[data-hover-anchor="name"]')!;
    expect(name).toHaveClass('min-w-0');
    expect(name.previousElementSibling).toHaveClass('shrink-0');
    // Kein whitespace-nowrap ohne Obergrenze mehr an den Textzellen: das Kürzen übernimmt truncate
    Array.from((row as HTMLTableRowElement).cells).slice(1, 6).forEach((cell) => expect(cell.innerHTML).not.toContain('whitespace-nowrap'));
  });

  it('cuts the Nebenkosten after three entries and marks the cell so the hover card still opens', () => {
    renderTable();

    const cell = screen.getAllByRole('row')[1].querySelector('[data-hover-anchor="nebenkosten"]')!;
    expect(cell).toHaveTextContent('100 €, 110 €, 120 €...');
    expect(cell).toHaveAttribute('data-hover-force', 'true');
  });
});

// Hover-Karte: eine geteilte Karte, erst beim Hover/Fokus gemountet, nur an wirklich abgeschnittenen Zellen
describe('TenantTable hover card', () => {
  const wohnungen = [{ id: 'w1', name: 'Dachgeschoss Mitte Maisonette (5 Zimmer, Einbauküche, zwei Balkone, Aufzug)' }];
  const tenant: Tenant = {
    id: '1',
    name: 'Maximilian-Alexander Friedrich-Wilhelm Hohenzollern-Sigmaringen',
    email: 'maximilian-alexander.hohenzollern-sigmaringen@sehr-lange-domain.example',
    telefonnummer: '+49 (0) 172 1234567 Durchwahl 4711',
    wohnung_id: 'w1',
    einzug: '2024-03-01',
    nebenkosten: [
      { id: 'n1', amount: '100', date: '2025-01-01' },
      { id: 'n2', amount: '110', date: '2025-04-01' },
      { id: 'n3', amount: '120', date: '2025-07-01' },
      { id: 'n4', amount: '130', date: '2025-10-01' },
    ],
  };
  const applicant: Tenant = {
    id: '2',
    name: 'Bewerberin Annabelle Schmidt-Nordenskiöld',
    email: 'annabelle@bewerbung.example',
    wohnung_id: 'w1',
    status: 'bewerber',
    bewerber_status: 'in_pruefung',
    bewerbung_score: 78,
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
    truncated = true;
  });

  const renderTable = (props: Partial<React.ComponentProps<typeof TenantTable>> = {}) =>
    render(<TenantTable tenants={[tenant]} wohnungen={wohnungen} filter="all" searchQuery="" {...props} />);
  const anchor = (key: string) => screen.getAllByRole('row')[1].querySelector(`[data-hover-anchor="${key}"]`) as HTMLElement;
  const pointerOver = (el: HTMLElement, pointerType = 'mouse') => {
    // jsdom kennt PointerEvent nicht überall: pointerType am Event setzen, wie ein Browser es liefert
    const event = new Event('pointerover', { bubbles: true });
    Object.defineProperty(event, 'pointerType', { value: pointerType });
    act(() => { el.dispatchEvent(event); });
  };
  const card = () => screen.queryByTestId('tenant-hover-card');

  it('mounts nothing before the first hover or focus', () => {
    renderTable();

    expect(card()).not.toBeInTheDocument();
    expect(document.querySelector('[data-radix-popper-content-wrapper]')).not.toBeInTheDocument();
    expect(document.querySelector('span[aria-hidden="true"][style*="fixed"]')).not.toBeInTheDocument();
  });

  it('shows all data of the tenant when a truncated cell is hovered', async () => {
    renderTable();

    pointerOver(anchor('email'));

    const content = await screen.findByTestId('tenant-hover-card');
    expect(within(content).getByText(tenant.name)).toBeInTheDocument();
    expect(within(content).getByText(tenant.email!)).toBeInTheDocument();
    expect(within(content).getByText(tenant.telefonnummer!)).toBeInTheDocument();
    expect(within(content).getByText(wohnungen[0].name)).toBeInTheDocument();
    expect(within(content).getByText('01.03.2024')).toBeInTheDocument();
    // alle Nebenkosten-Einträge, nicht nur die ersten drei
    ['100 €', '110 €', '120 €', '130 €'].forEach((amount) => expect(within(content).getByText(amount)).toBeInTheDocument());
    expect(within(content).getByText('ab 01.10.2025')).toBeInTheDocument();
  });

  it('shows no card for cells that are not truncated', async () => {
    truncated = false;
    renderTable();

    pointerOver(anchor('email'));
    await new Promise((resolve) => setTimeout(resolve, 600));

    expect(card()).not.toBeInTheDocument();
  });

  it('shows no card on touch input (no hover there; the row tap opens the editor)', async () => {
    renderTable();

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
      renderTable();

      act(() => { screen.getByRole('checkbox', { name: `Mieter ${tenant.name} auswählen` }).focus(); });
      expect(await screen.findByTestId('tenant-hover-card')).toBeInTheDocument();

      fireEvent.keyDown(document, { key: 'Escape' });
      await waitFor(() => expect(card()).not.toBeInTheDocument());
    } finally {
      matches.mockRestore();
    }
  });

  it('does not disturb the row click: clicking the card does not edit, clicking the row does', async () => {
    const onEdit = jest.fn();
    renderTable({ onEdit });

    pointerOver(anchor('email'));
    fireEvent.click(await screen.findByTestId('tenant-hover-card'));
    expect(onEdit).not.toHaveBeenCalled();

    fireEvent.click(anchor('name'));
    expect(onEdit).toHaveBeenCalledWith(expect.objectContaining({ id: '1' }));
  });

  it('shows score and status instead of the Nebenkosten in applicant mode', async () => {
    render(<TenantTable tenants={[applicant]} wohnungen={wohnungen} filter="all" searchQuery="" mode="applicants" />);

    pointerOver(anchor('email'));

    const content = await screen.findByTestId('tenant-hover-card');
    expect(within(content).getByText('7.8 / 10')).toBeInTheDocument();
    expect(within(content).getByText('In Prüfung')).toBeInTheDocument();
    expect(within(content).queryByText('Nebenkosten')).not.toBeInTheDocument();
    expect(within(content).getByText(applicant.email!)).toBeInTheDocument();
  });

  it('does not animate with transform (no zoom/slide), only appears', async () => {
    renderTable();

    pointerOver(anchor('email'));

    const content = (await screen.findByTestId('tenant-hover-card')).parentElement!;
    expect(content).toHaveStyle({ animation: 'none' });
    expect(content.className).not.toMatch(/backdrop-blur|hover:scale/);
  });
});
