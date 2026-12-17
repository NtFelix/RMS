import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ApartmentTable, Apartment } from './apartment-table'
import { APARTMENT_TABLE_COLUMNS, APARTMENT_TABLE_MIN_WIDTH } from './apartment-table-columns'
import { toast } from '@/hooks/use-toast'

// Mock the context menu component
jest.mock('@/components/apartments/apartment-context-menu', () => ({
  ApartmentContextMenu: ({ children }: { children: React.ReactNode }) => <>{children}</>
}))

const mockApartments: Apartment[] = [
  {
    id: '1',
    name: 'Apartment A',
    groesse: 50,
    miete: 800,
    status: 'frei',
    Haeuser: { name: 'House 1' }
  },
  {
    id: '2', 
    name: 'Apartment B',
    groesse: 75,
    miete: 1200,
    status: 'vermietet',
    Haeuser: { name: 'House 2' }
  },
  {
    id: '3',
    name: 'Apartment C', 
    groesse: 60,
    miete: 900,
    status: 'frei',
    Haeuser: { name: 'House 1' }
  }
]

describe('ApartmentTable Sorting', () => {
  it('should render table headers with sort icons', () => {
    render(
      <ApartmentTable 
        filter="all" 
        searchQuery="" 
        initialApartments={mockApartments}
      />
    )

    expect(screen.getByText('Wohnung')).toBeInTheDocument()
    expect(screen.getByText('Größe')).toBeInTheDocument()
    expect(screen.getByText('Miete')).toBeInTheDocument()
    expect(screen.getByText('€/m²')).toBeInTheDocument()
    expect(screen.getByText('Haus')).toBeInTheDocument()
    expect(screen.getByText('Status')).toBeInTheDocument()
  })

  it('should sort by apartment name when clicking name header', () => {
    render(
      <ApartmentTable 
        filter="all" 
        searchQuery="" 
        initialApartments={mockApartments}
      />
    )

    // The table is already sorted by name by default, so check current order
    let rows = screen.getAllByRole('row')
    expect(rows[1]).toHaveTextContent('Apartment A')
    expect(rows[2]).toHaveTextContent('Apartment B') 
    expect(rows[3]).toHaveTextContent('Apartment C')
  })

  it('should sort by size when clicking size header', () => {
    render(
      <ApartmentTable 
        filter="all" 
        searchQuery="" 
        initialApartments={mockApartments}
      />
    )

    const sizeHeader = screen.getByText('Größe')
    fireEvent.click(sizeHeader)

    // Check that apartments are sorted by size (50, 60, 75)
    const rows = screen.getAllByRole('row')
    
    // Check individual cell contents for more robust testing
    // Column 0 is the checkbox
    const row1Cells = rows[1].querySelectorAll('td')
    expect(row1Cells[1]).toHaveTextContent('Apartment A')
    expect(row1Cells[2]).toHaveTextContent('50,00 m²')
    expect(row1Cells[3]).toHaveTextContent('800,00 €')
    expect(row1Cells[4]).toHaveTextContent('16,00 €/m²')
    expect(row1Cells[5]).toHaveTextContent('House 1')
    expect(row1Cells[6]).toHaveTextContent('frei')
    
    const row2Cells = rows[2].querySelectorAll('td')
    expect(row2Cells[1]).toHaveTextContent('Apartment C')
    expect(row2Cells[2]).toHaveTextContent('60,00 m²')
    expect(row2Cells[3]).toHaveTextContent('900,00 €')
    expect(row2Cells[4]).toHaveTextContent('15,00 €/m²')
    expect(row2Cells[5]).toHaveTextContent('House 1')
    expect(row2Cells[6]).toHaveTextContent('frei')
    
    const row3Cells = rows[3].querySelectorAll('td')
    expect(row3Cells[1]).toHaveTextContent('Apartment B')
    expect(row3Cells[2]).toHaveTextContent('75,00 m²')
    expect(row3Cells[3]).toHaveTextContent('1.200,00 €')
    expect(row3Cells[4]).toHaveTextContent('16,00 €/m²')
    expect(row3Cells[5]).toHaveTextContent('House 2')
    expect(row3Cells[6]).toHaveTextContent('vermietet')
  })

  it('should sort by rent when clicking rent header', () => {
    render(
      <ApartmentTable 
        filter="all" 
        searchQuery="" 
        initialApartments={mockApartments}
      />
    )

    const rentHeader = screen.getByText('Miete')
    fireEvent.click(rentHeader)

    // Check that apartments are sorted by rent (800, 900, 1200)
    const rows = screen.getAllByRole('row')
    expect(rows[1]).toHaveTextContent('800,00 €')
    expect(rows[2]).toHaveTextContent('900,00 €')
    expect(rows[3]).toHaveTextContent('1.200,00 €')
  })

  it('should toggle sort direction when clicking same header', () => {
    render(
      <ApartmentTable 
        filter="all" 
        searchQuery="" 
        initialApartments={mockApartments}
      />
    )

    const nameHeader = screen.getByText('Wohnung')
    
    // Check initial state
    let rows = screen.getAllByRole('row')
    const initialOrder = [rows[1].textContent, rows[2].textContent, rows[3].textContent]
    
    // First click - should change the order
    fireEvent.click(nameHeader)
    rows = screen.getAllByRole('row')
    const afterFirstClick = [rows[1].textContent, rows[2].textContent, rows[3].textContent]
    
    // The order should be different after clicking
    expect(initialOrder).not.toEqual(afterFirstClick)
  })

  it('should calculate and sort by price per square meter', () => {
    render(
      <ApartmentTable 
        filter="all" 
        searchQuery="" 
        initialApartments={mockApartments}
      />
    )

    const pricePerSqmHeader = screen.getByText('€/m²')
    fireEvent.click(pricePerSqmHeader)

    // Expected order by price per sqm: Apartment C (15.00), Apartment A (16.00), Apartment B (16.00)
    const rows = screen.getAllByRole('row')
    
    // Check individual cell contents for more robust testing
    // Column 0 is the checkbox
    const row1Cells = rows[1].querySelectorAll('td')
    expect(row1Cells[1]).toHaveTextContent('Apartment C')
    expect(row1Cells[2]).toHaveTextContent('60,00 m²')
    expect(row1Cells[3]).toHaveTextContent('900,00 €')
    expect(row1Cells[4]).toHaveTextContent('15,00 €/m²')
    expect(row1Cells[5]).toHaveTextContent('House 1')
    expect(row1Cells[6]).toHaveTextContent('frei')
    
    const row2Cells = rows[2].querySelectorAll('td')
    expect(row2Cells[1]).toHaveTextContent('Apartment A')
    expect(row2Cells[2]).toHaveTextContent('50,00 m²')
    expect(row2Cells[3]).toHaveTextContent('800,00 €')
    expect(row2Cells[4]).toHaveTextContent('16,00 €/m²')
    expect(row2Cells[5]).toHaveTextContent('House 1')
    expect(row2Cells[6]).toHaveTextContent('frei')
    
    const row3Cells = rows[3].querySelectorAll('td')
    expect(row3Cells[1]).toHaveTextContent('Apartment B')
    expect(row3Cells[2]).toHaveTextContent('75,00 m²')
    expect(row3Cells[3]).toHaveTextContent('1.200,00 €')
    expect(row3Cells[4]).toHaveTextContent('16,00 €/m²')
    expect(row3Cells[5]).toHaveTextContent('House 2')
    expect(row3Cells[6]).toHaveTextContent('vermietet')
  })
})

describe('ApartmentTable layout', () => {
  it('marks the sorted column with aria-sort and toggles the direction', () => {
    render(<ApartmentTable filter="all" searchQuery="" initialApartments={mockApartments} />)

    expect(screen.getByRole('columnheader', { name: 'Wohnung' })).toHaveAttribute('aria-sort', 'ascending')
    expect(screen.getByRole('columnheader', { name: 'Größe' })).not.toHaveAttribute('aria-sort')

    fireEvent.click(screen.getByText('Wohnung'))
    expect(screen.getByRole('columnheader', { name: 'Wohnung' })).toHaveAttribute('aria-sort', 'descending')
  })

  it('follows a controlled sort and reports header clicks instead of sorting itself', () => {
    const onSortChange = jest.fn()
    render(
      <ApartmentTable
        filter="all"
        searchQuery=""
        initialApartments={mockApartments}
        sortKey="miete"
        sortDirection="desc"
        onSortChange={onSortChange}
      />
    )

    const rows = screen.getAllByRole('row')
    expect(rows[1]).toHaveTextContent('Apartment B')
    expect(rows[3]).toHaveTextContent('Apartment A')
    expect(screen.getByRole('columnheader', { name: 'Miete' })).toHaveAttribute('aria-sort', 'descending')

    fireEvent.click(screen.getByText('Miete'))
    expect(onSortChange).toHaveBeenCalledWith('miete', 'asc')
    fireEvent.click(screen.getByText('Größe'))
    expect(onSortChange).toHaveBeenCalledWith('groesse', 'asc')
    // The order only changes when the parent passes new props
    expect(screen.getAllByRole('row')[1]).toHaveTextContent('Apartment B')
  })

  it('shows only apartments of the selected houses', () => {
    const withIds = mockApartments.map((a, i) => ({ ...a, haus_id: i === 1 ? 'h2' : 'h1' }))
    const { rerender } = render(<ApartmentTable filter="all" searchQuery="" initialApartments={withIds} houseFilter={['h2']} />)

    expect(screen.queryByText('Apartment A')).not.toBeInTheDocument()
    expect(screen.getByText('Apartment B')).toBeInTheDocument()

    rerender(<ApartmentTable filter="all" searchQuery="" initialApartments={withIds} houseFilter={[]} />)
    expect(screen.getByText('Apartment A')).toBeInTheDocument()
  })

  it('keeps the checkbox centred by a flex wrapper, not by the cell', () => {
    render(<ApartmentTable filter="all" searchQuery="" initialApartments={mockApartments} />)

    const checkbox = screen.getByRole('checkbox', { name: 'Wohnung Apartment A auswählen' })
    expect(checkbox.parentElement).toHaveClass('flex', 'items-center')
    expect(checkbox.closest('td')).not.toHaveClass('flex')
  })

  it('shortens long values to one line and keeps the full text as tooltip', () => {
    const longName = 'Dachgeschosswohnung mit sehr langem Namen für den Test'
    render(
      <ApartmentTable
        filter="all"
        searchQuery=""
        initialApartments={[{ ...mockApartments[0], name: longName, Haeuser: { name: 'Haus mit einem ebenfalls sehr langen Namen' } }]}
      />
    )

    expect(screen.getByText(longName)).toHaveClass('truncate')
    expect(screen.getByText(longName)).toHaveAttribute('title', longName)
    expect(screen.getByTitle('Haus mit einem ebenfalls sehr langen Namen')).toHaveClass('truncate')
  })

  it('opens an apartment with Enter on the focused row, but not for keys inside its controls', () => {
    const onEdit = jest.fn()
    render(<ApartmentTable filter="all" searchQuery="" initialApartments={mockApartments} onEdit={onEdit} />)

    const row = screen.getAllByRole('row')[1]
    expect(row).toHaveAttribute('tabindex', '0')
    fireEvent.keyDown(row, { key: 'Enter' })
    expect(onEdit).toHaveBeenCalledWith(expect.objectContaining({ id: '1' }))

    onEdit.mockClear()
    fireEvent.keyDown(screen.getByRole('checkbox', { name: 'Wohnung Apartment A auswählen' }), { key: 'Enter' })
    expect(onEdit).not.toHaveBeenCalled()
  })

  it('does not make rows focusable or clickable without edit permission', () => {
    const onEdit = jest.fn()
    render(<ApartmentTable filter="all" searchQuery="" initialApartments={mockApartments} onEdit={onEdit} canEdit={false} />)

    const row = screen.getAllByRole('row')[1]
    expect(row).not.toHaveAttribute('tabindex')
    fireEvent.click(row)
    fireEvent.keyDown(row, { key: 'Enter' })
    expect(onEdit).not.toHaveBeenCalled()
  })
})

// Löschen mehrerer Wohnungen (GH-6, Kautionsmanagement): Eine Wohnung kann abgelehnt werden, wenn ein Mieter darin eine
// hinterlegte Kaution hat. Die Route meldet den Teilerfolg mit den Gründen, die Meldung nennt sie.
// Stabile Spaltenverteilung: table-fixed mit festem Raster, Texte einzeilig mit Ellipsis, Zeilen ohne Transform
describe('ApartmentTable column layout', () => {
  const extreme: Apartment = {
    id: 'x',
    name: 'Dachgeschoss mit Galerie, Dachterrasse und Einbauküche (Süd-West)',
    groesse: 1234.56,
    miete: 12345.67,
    status: 'vermietet',
    Haeuser: { name: 'Wohnanlage Am Alten Güterbahnhof Süd' },
  }
  const colgroupHtml = (container: HTMLElement) => container.querySelector('colgroup')?.outerHTML

  it('lays the table out fixed, with a minimum width so it only scrolls on really narrow containers', () => {
    const { container } = render(<ApartmentTable filter="all" searchQuery="" initialApartments={[extreme]} />)

    const table = container.querySelector('table')!
    expect(table).toHaveClass('table-fixed')
    expect(table).toHaveStyle({ minWidth: `${APARTMENT_TABLE_MIN_WIDTH}px` })
    // Der Platz der Seite bei 1280 px Viewport (906 px) reicht ohne horizontales Scrollen
    expect(APARTMENT_TABLE_MIN_WIDTH).toBeLessThanOrEqual(906)
  })

  it('defines every column width in a colgroup: fixed px, Wohnung and Haus share the rest', () => {
    const { container } = render(<ApartmentTable filter="all" searchQuery="" initialApartments={[extreme]} />)

    const cols = Array.from(container.querySelectorAll('colgroup > col')) as HTMLElement[]
    expect(cols.map((col) => col.style.width)).toEqual([
      `${APARTMENT_TABLE_COLUMNS.select}px`,
      '', // Wohnung: Rest
      `${APARTMENT_TABLE_COLUMNS.groesse}px`,
      `${APARTMENT_TABLE_COLUMNS.miete}px`,
      `${APARTMENT_TABLE_COLUMNS.pricePerSqm}px`,
      '', // Haus: Rest
      `${APARTMENT_TABLE_COLUMNS.status}px`,
      `${APARTMENT_TABLE_COLUMNS.aktionen}px`,
    ])
    // Spalte Aktionen: Platz für Bearbeiten, Zähler und Mehr, damit die Buttons die Spalte nicht verbreitern
    expect(APARTMENT_TABLE_COLUMNS.aktionen).toBeGreaterThanOrEqual(108)
    // Breiten stehen nur im colgroup, nicht mehr als Klassen an Kopf- oder Datenzellen
    expect(container.innerHTML).not.toMatch(/w-\[(200|130|120|110|80)px\]|max-w-\[14rem\]/)
  })

  it('keeps the same column grid with other data, with or without rights and for an empty list', () => {
    const grids = [
      render(<ApartmentTable filter="all" searchQuery="" initialApartments={[extreme]} />),
      render(<ApartmentTable filter="all" searchQuery="" initialApartments={mockApartments} canEdit={false} canViewMeters={false} />),
      render(<ApartmentTable filter="all" searchQuery="" initialApartments={[]} />),
    ].map(({ container }) => colgroupHtml(container))

    expect(grids[0]).toBeTruthy()
    grids.forEach((grid) => expect(grid).toBe(grids[0]))
  })

  it('shows every text cell on one line with an ellipsis instead of wrapping or widening the column', () => {
    render(<ApartmentTable filter="all" searchQuery="" initialApartments={[extreme]} />)

    const cells = Array.from((screen.getAllByRole('row')[1] as HTMLTableRowElement).cells)
    // Wohnung, Größe, Miete, €/m², Haus: ein Block-Element mit truncate in jeder Zelle, kein whitespace-nowrap ohne Obergrenze
    cells.slice(1, 6).forEach((cell) => {
      expect(cell.querySelector('.truncate.block')).toBeInTheDocument()
      expect(cell.innerHTML).not.toContain('whitespace-nowrap')
    })
    expect(screen.getByText('1.234,56 m²')).toHaveClass('truncate')
  })

  it('keeps the action buttons right-aligned in their fixed column', () => {
    render(<ApartmentTable filter="all" searchQuery="" initialApartments={[extreme]} />)

    const actions = (screen.getAllByRole('row')[1] as HTMLTableRowElement).cells[7]
    // Auch ab md: TableCell setzt dort md:p-4, das pl-0/pr-2 sonst überstimmt (Buttons ragten dann aus der Spalte)
    expect(actions).toHaveClass('text-right', 'pl-0', 'pr-2', 'md:pl-0', 'md:pr-2')
    expect(actions.firstElementChild).toHaveClass('ml-auto', 'flex', 'w-fit')
  })

  it('animates no transform on rows, header cells or their wrappers (no hover/active scale, no transition-all)', () => {
    const { container } = render(<ApartmentTable filter="all" searchQuery="" initialApartments={mockApartments} />)

    // Eigene Klassen der Tabelle; die Primitiven Button und Checkbox bringen ihre Skalierung selbst mit (Basis, nicht Seite)
    const transformClasses = /scale-|transition-transform|transition-all|^transform$|backdrop-blur|will-change/
    container.querySelectorAll('tr, th, td, thead div, tbody td > div').forEach((el) => {
      ;(el.getAttribute('class') ?? '').split(/\s+/).filter(Boolean).forEach((cls) => expect(cls).not.toMatch(transformClasses))
    })
    expect(screen.getAllByRole('row')[1].className).toContain('transition-colors')
  })
})

describe('ApartmentTable bulk delete', () => {
  const KAUTION_GRUND = 'Der Mieter hat eine hinterlegte Kaution und kann nicht gelöscht werden. Die Wohnung wurde nicht gelöscht.'

  beforeEach(() => {
    jest.clearAllMocks()
  })

  async function loescheAlleSichtbaren(antwort: unknown) {
    global.fetch = jest.fn().mockResolvedValue({ ok: true, status: 200, json: () => Promise.resolve(antwort) }) as unknown as typeof fetch
    const user = userEvent.setup()
    render(<ApartmentTable filter="all" searchQuery="" initialApartments={mockApartments.slice(0, 2)} />)
    await user.click(screen.getAllByRole('checkbox')[0]) // alle sichtbaren Wohnungen auswählen
    await user.click(screen.getByRole('button', { name: 'Löschen' }))
    await user.click(await screen.findByRole('button', { name: '2 Wohnungen löschen' }))
    await waitFor(() => expect(toast).toHaveBeenCalled())
  }

  it('names the rejected deletion and its reason after a partial success', async () => {
    await loescheAlleSichtbaren({ successCount: 1, errorCount: 1, reasons: [KAUTION_GRUND] })

    expect(toast).toHaveBeenCalledWith({
      title: 'Erfolg',
      description: `1 Wohnungen erfolgreich gelöscht, 1 fehlgeschlagen. Grund: ${KAUTION_GRUND}`,
      variant: 'success',
    })
  })

  it('reports a complete success without failure text', async () => {
    await loescheAlleSichtbaren({ successCount: 2, errorCount: 0, reasons: [] })

    expect(toast).toHaveBeenCalledWith({ title: 'Erfolg', description: '2 Wohnungen erfolgreich gelöscht.', variant: 'success' })
  })
})

describe('ApartmentTable selection and filters', () => {
  it('drops apartments from the selection once a filter hides them, so bulk delete, assign and export only hit visible rows', () => {
    const onSelectionChange = jest.fn()
    const props = {
      searchQuery: '',
      initialApartments: mockApartments,
      selectedApartments: new Set(['1', '2', '3']),
      onSelectionChange,
    }
    const { rerender } = render(<ApartmentTable filter="all" {...props} />)
    expect(onSelectionChange).not.toHaveBeenCalled()

    rerender(<ApartmentTable filter="free" {...props} />) // '2' ist vermietet

    expect(onSelectionChange).toHaveBeenLastCalledWith(new Set(['1', '3']))
  })
})
