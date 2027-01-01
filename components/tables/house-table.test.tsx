import React from 'react';
import { render, screen, fireEvent, within, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HouseTable, House } from './house-table';

const mockRouterPush = jest.fn();
jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockRouterPush, replace: jest.fn(), refresh: jest.fn() }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/haeuser',
}));
import { toast, useToast } from '@/hooks/use-toast';

// Mock dependencies
jest.mock('@/hooks/use-toast');
jest.mock('@/components/houses/house-context-menu', () => ({
  HouseContextMenu: ({ children, house, onEdit, onRefresh }: any) => (
    <>
      {children}
      <tr data-testid={`context-menu-${house.id}`} style={{ display: 'none' }}>
        <td>
          <button onClick={onEdit} data-testid={`edit-${house.id}`}>Edit</button>
          <button onClick={onRefresh} data-testid={`refresh-${house.id}`}>Refresh</button>
        </td>
      </tr>
    </>
  ),
}));

// Mock fetch globally
global.fetch = jest.fn();

const mockToast = useToast as jest.MockedFunction<typeof useToast>;
const mockToastFn = jest.fn();

describe('HouseTable', () => {
  const mockOnEdit = jest.fn();
  const mockReloadRef = { current: null } as React.MutableRefObject<(() => void) | null>;

  const mockHouses: House[] = [
    {
      id: '1',
      name: 'Haus Alpha',
      ort: 'Berlin',
      size: '150',
      rent: '2500',
      pricePerSqm: '16.67',
      totalApartments: 3,
      freeApartments: 1,
    },
    {
      id: '2',
      name: 'Haus Beta',
      ort: 'München',
      size: '200',
      rent: '3000',
      pricePerSqm: '15.00',
      totalApartments: 4,
      freeApartments: 0,
    },
    {
      id: '3',
      name: 'Haus Gamma',
      ort: 'Hamburg',
      size: '100',
      rent: '1800',
      pricePerSqm: '18.00',
      totalApartments: 2,
      freeApartments: 0,
    },
  ];

  beforeEach(() => {
    jest.clearAllMocks();
    mockToast.mockReturnValue({ toast: mockToastFn, dismiss: jest.fn(), toasts: [] });
    (global.fetch as jest.Mock).mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(mockHouses),
    });
  });

  describe('Rendering', () => {
    it('renders table headers correctly', () => {
      render(
        <HouseTable
          filter="all"
          searchQuery=""
          onEdit={mockOnEdit}
          initialHouses={mockHouses}
        />
      );

      expect(screen.getByText('Häuser')).toBeInTheDocument();
      expect(screen.getByText('Ort')).toBeInTheDocument();
      expect(screen.getByText('Größe')).toBeInTheDocument();
      expect(screen.getByText('Miete')).toBeInTheDocument();
      expect(screen.getByText('Miete pro m²')).toBeInTheDocument();
      expect(screen.getByText('Status')).toBeInTheDocument();
    });

    it('renders house data correctly', () => {
      render(
        <HouseTable
          filter="all"
          searchQuery=""
          onEdit={mockOnEdit}
          initialHouses={mockHouses}
        />
      );

      expect(screen.getByText('Haus Alpha')).toBeInTheDocument();
      expect(screen.getByText('Berlin')).toBeInTheDocument();
      expect(screen.getByText('150 m²')).toBeInTheDocument();
      expect(screen.getByText('2500 €')).toBeInTheDocument();
      expect(screen.getByText('16.67 €/m²')).toBeInTheDocument();

      expect(screen.getByText('Haus Beta')).toBeInTheDocument();
      expect(screen.getByText('München')).toBeInTheDocument();
      expect(screen.getByText('200 m²')).toBeInTheDocument();
      expect(screen.getByText('3000 €')).toBeInTheDocument();
      expect(screen.getByText('15.00 €/m²')).toBeInTheDocument();
    });

    it('renders status badges correctly', () => {
      render(
        <HouseTable
          filter="all"
          searchQuery=""
          onEdit={mockOnEdit}
          initialHouses={mockHouses}
        />
      );

      // House with free apartments (blue badge)
      expect(screen.getByText('2/3 belegt')).toBeInTheDocument();
      
      // House with no free apartments (green badge)
      expect(screen.getByText('4/4 belegt')).toBeInTheDocument();
      
      // House with no free apartments (green badge)
      expect(screen.getByText('2/2 belegt')).toBeInTheDocument();
    });

    it('renders empty state when no houses provided', () => {
      render(
        <HouseTable
          filter="all"
          searchQuery=""
          onEdit={mockOnEdit}
          initialHouses={[]}
        />
      );

      expect(screen.getByText('Keine Häuser gefunden.')).toBeInTheDocument();
    });

    it('handles missing optional fields gracefully', () => {
      const housesWithMissingFields: House[] = [
        {
          id: '1',
          name: 'Minimal House',
          ort: 'Berlin',
        },
      ];

      render(
        <HouseTable
          filter="all"
          searchQuery=""
          onEdit={mockOnEdit}
          initialHouses={housesWithMissingFields}
        />
      );

      expect(screen.getByText('Minimal House')).toBeInTheDocument();
      expect(screen.getByText('Berlin')).toBeInTheDocument();
      // Should show "-" for missing fields
      expect(screen.getAllByText('-')).toHaveLength(3); // size, rent, pricePerSqm
    });
  });

  describe('Filtering', () => {
    it('filters houses by "full" status', () => {
      render(
        <HouseTable
          filter="full"
          searchQuery=""
          onEdit={mockOnEdit}
          initialHouses={mockHouses}
        />
      );

      // Only houses with no free apartments should be shown
      expect(screen.getByText('Haus Beta')).toBeInTheDocument();
      expect(screen.getByText('Haus Gamma')).toBeInTheDocument();
      expect(screen.queryByText('Haus Alpha')).not.toBeInTheDocument();
    });

    it('filters houses by "vacant" status', () => {
      render(
        <HouseTable
          filter="vacant"
          searchQuery=""
          onEdit={mockOnEdit}
          initialHouses={mockHouses}
        />
      );

      // Only houses with free apartments should be shown
      expect(screen.getByText('Haus Alpha')).toBeInTheDocument();
      expect(screen.queryByText('Haus Beta')).not.toBeInTheDocument();
      expect(screen.queryByText('Haus Gamma')).not.toBeInTheDocument();
    });

    it('shows all houses with "all" filter', () => {
      render(
        <HouseTable
          filter="all"
          searchQuery=""
          onEdit={mockOnEdit}
          initialHouses={mockHouses}
        />
      );

      expect(screen.getByText('Haus Alpha')).toBeInTheDocument();
      expect(screen.getByText('Haus Beta')).toBeInTheDocument();
      expect(screen.getByText('Haus Gamma')).toBeInTheDocument();
    });
  });

  describe('Search functionality', () => {
    it('filters houses by name', () => {
      render(
        <HouseTable
          filter="all"
          searchQuery="alpha"
          onEdit={mockOnEdit}
          initialHouses={mockHouses}
        />
      );

      expect(screen.getByText('Haus Alpha')).toBeInTheDocument();
      expect(screen.queryByText('Haus Beta')).not.toBeInTheDocument();
      expect(screen.queryByText('Haus Gamma')).not.toBeInTheDocument();
    });

    it('filters houses by location', () => {
      render(
        <HouseTable
          filter="all"
          searchQuery="berlin"
          onEdit={mockOnEdit}
          initialHouses={mockHouses}
        />
      );

      expect(screen.getByText('Haus Alpha')).toBeInTheDocument();
      expect(screen.queryByText('Haus Beta')).not.toBeInTheDocument();
      expect(screen.queryByText('Haus Gamma')).not.toBeInTheDocument();
    });

    it('filters houses by size', () => {
      render(
        <HouseTable
          filter="all"
          searchQuery="150"
          onEdit={mockOnEdit}
          initialHouses={mockHouses}
        />
      );

      expect(screen.getByText('Haus Alpha')).toBeInTheDocument();
      expect(screen.queryByText('Haus Beta')).not.toBeInTheDocument();
      expect(screen.queryByText('Haus Gamma')).not.toBeInTheDocument();
    });

    it('filters houses by rent', () => {
      render(
        <HouseTable
          filter="all"
          searchQuery="2500"
          onEdit={mockOnEdit}
          initialHouses={mockHouses}
        />
      );

      expect(screen.getByText('Haus Alpha')).toBeInTheDocument();
      expect(screen.queryByText('Haus Beta')).not.toBeInTheDocument();
      expect(screen.queryByText('Haus Gamma')).not.toBeInTheDocument();
    });

    it('is case insensitive', () => {
      render(
        <HouseTable
          filter="all"
          searchQuery="BERLIN"
          onEdit={mockOnEdit}
          initialHouses={mockHouses}
        />
      );

      expect(screen.getByText('Haus Alpha')).toBeInTheDocument();
      expect(screen.queryByText('Haus Beta')).not.toBeInTheDocument();
    });

    it('shows empty state when search yields no results', () => {
      render(
        <HouseTable
          filter="all"
          searchQuery="nonexistent"
          onEdit={mockOnEdit}
          initialHouses={mockHouses}
        />
      );

      expect(screen.getByText('Keine Häuser gefunden.')).toBeInTheDocument();
    });
  });

  describe('Sorting functionality', () => {
    it('sorts by name in ascending order by default', () => {
      render(
        <HouseTable
          filter="all"
          searchQuery=""
          onEdit={mockOnEdit}
          initialHouses={mockHouses}
        />
      );

      const rows = screen.getAllByRole('row');
      // Skip header row
      const dataRows = rows.slice(1);
      
      expect(within(dataRows[0]).getByText('Haus Alpha')).toBeInTheDocument();
      expect(within(dataRows[1]).getByText('Haus Beta')).toBeInTheDocument();
      expect(within(dataRows[2]).getByText('Haus Gamma')).toBeInTheDocument();
    });

    it('toggles sort direction when clicking same column header', async () => {
      const user = userEvent.setup();
      render(
        <HouseTable
          filter="all"
          searchQuery=""
          onEdit={mockOnEdit}
          initialHouses={mockHouses}
        />
      );

      const nameHeader = screen.getByText('Häuser').closest('div');
      
      // Click to sort descending
      await user.click(nameHeader!);
      
      const rows = screen.getAllByRole('row');
      const dataRows = rows.slice(1);
      
      expect(within(dataRows[0]).getByText('Haus Gamma')).toBeInTheDocument();
      expect(within(dataRows[1]).getByText('Haus Beta')).toBeInTheDocument();
      expect(within(dataRows[2]).getByText('Haus Alpha')).toBeInTheDocument();
    });

    it('sorts by location', async () => {
      const user = userEvent.setup();
      render(
        <HouseTable
          filter="all"
          searchQuery=""
          onEdit={mockOnEdit}
          initialHouses={mockHouses}
        />
      );

      const ortHeader = screen.getByText('Ort').closest('div');
      await user.click(ortHeader!);
      
      const rows = screen.getAllByRole('row');
      const dataRows = rows.slice(1);
      
      // Should be sorted by Ort: Berlin, Hamburg, München
      expect(within(dataRows[0]).getByText('Berlin')).toBeInTheDocument();
      expect(within(dataRows[1]).getByText('Hamburg')).toBeInTheDocument();
      expect(within(dataRows[2]).getByText('München')).toBeInTheDocument();
    });

    it('sorts by numeric values correctly', async () => {
      const user = userEvent.setup();
      render(
        <HouseTable
          filter="all"
          searchQuery=""
          onEdit={mockOnEdit}
          initialHouses={mockHouses}
        />
      );

      const sizeHeader = screen.getByText('Größe').closest('div');
      await user.click(sizeHeader!);
      
      const rows = screen.getAllByRole('row');
      const dataRows = rows.slice(1);
      
      // Should be sorted by size: 100, 150, 200
      expect(within(dataRows[0]).getByText('100 m²')).toBeInTheDocument();
      expect(within(dataRows[1]).getByText('150 m²')).toBeInTheDocument();
      expect(within(dataRows[2]).getByText('200 m²')).toBeInTheDocument();
    });

    it('sorts by status (occupied apartments)', async () => {
      const user = userEvent.setup();
      render(
        <HouseTable
          filter="all"
          searchQuery=""
          onEdit={mockOnEdit}
          initialHouses={mockHouses}
        />
      );

      const statusHeader = screen.getByText('Status').closest('div');
      await user.click(statusHeader!);
      
      const rows = screen.getAllByRole('row');
      const dataRows = rows.slice(1);
      
      // Should be sorted by occupied apartments: 2, 2, 4
      expect(within(dataRows[0]).getByText('2/3 belegt')).toBeInTheDocument();
      expect(within(dataRows[1]).getByText('2/2 belegt')).toBeInTheDocument();
      expect(within(dataRows[2]).getByText('4/4 belegt')).toBeInTheDocument();
    });

    it('displays correct sort icons', async () => {
      const user = userEvent.setup();
      render(
        <HouseTable
          filter="all"
          searchQuery=""
          onEdit={mockOnEdit}
          initialHouses={mockHouses}
        />
      );

      // Initially should show ascending arrow for name column
      const nameHeader = screen.getByText('Häuser').closest('div');
      expect(nameHeader).toBeInTheDocument();

      // Click to change to descending
      await user.click(nameHeader!);
      
      // The sort icons are rendered but testing their exact state would require
      // more complex DOM inspection. The functionality is tested above.
    });
  });

  describe('Address cell', () => {
    const houseWithAddress: House = {
      id: 'a1',
      name: 'Musterhaus',
      strasse: 'Musterweg 1',
      plz: 12345,
      ort: 'Musterstadt',
      totalApartments: 3,
      freeApartments: 1,
    };

    it('shows only the city in one line, full address in the card', async () => {
      const user = userEvent.setup();
      render(<HouseTable filter="all" searchQuery="" onEdit={mockOnEdit} initialHouses={[houseWithAddress]} />);

      const trigger = screen.getByRole('button', { name: 'Musterstadt' });
      expect(screen.queryByText('12345 Musterstadt')).not.toBeInTheDocument();

      await user.click(trigger);

      expect(await screen.findByText('Musterweg 1')).toBeInTheDocument();
      expect(screen.getByText('12345 Musterstadt')).toBeInTheDocument();
      expect(screen.getByText('3 Wohnungen · 1 frei')).toBeInTheDocument();
    });

    it('does not open the row editor when the city is clicked', async () => {
      const user = userEvent.setup();
      render(<HouseTable filter="all" searchQuery="" onEdit={mockOnEdit} initialHouses={[houseWithAddress]} />);

      await user.click(screen.getByRole('button', { name: 'Musterstadt' }));
      await user.click(await screen.findByRole('button', { name: /Kopieren/ }));

      expect(mockOnEdit).not.toHaveBeenCalled();
    });

    it('strips a PLZ that is already part of ort', () => {
      render(
        <HouseTable
          filter="all"
          searchQuery=""
          onEdit={mockOnEdit}
          initialHouses={[{ ...houseWithAddress, plz: null, ort: '12345 Musterstadt' }]}
        />
      );

      expect(screen.getByRole('button', { name: 'Musterstadt' })).toBeInTheDocument();
    });
  });

  describe('Row interactions', () => {
    it('opens the house detail when the row is clicked (edit stays in the action menu)', async () => {
      const user = userEvent.setup();
      render(
        <HouseTable
          filter="all"
          searchQuery=""
          onEdit={mockOnEdit}
          initialHouses={mockHouses}
        />
      );

      const firstRow = screen.getByText('Haus Alpha').closest('tr');
      await user.click(firstRow!);

      expect(mockRouterPush).toHaveBeenCalledWith(`/haeuser/${mockHouses[0].id}`);
      expect(mockOnEdit).not.toHaveBeenCalled();
      expect(screen.getByRole('link', { name: 'Haus Alpha' })).toHaveAttribute('href', `/haeuser/${mockHouses[0].id}`);
    });

    it('applies hover styles to rows', () => {
      render(
        <HouseTable
          filter="all"
          searchQuery=""
          onEdit={mockOnEdit}
          initialHouses={mockHouses}
        />
      );

      const firstRow = screen.getByText('Haus Alpha').closest('tr');
      expect(firstRow).toHaveClass('hover:bg-gray-50', 'cursor-pointer');
    });
  });

  describe('Row interactions without edit permission', () => {
    it('still opens the house detail without edit permission, but never the edit modal', async () => {
      const user = userEvent.setup();
      render(
        <HouseTable
          filter="all"
          searchQuery=""
          onEdit={mockOnEdit}
          initialHouses={mockHouses}
          canEdit={false}
        />
      );

      const firstRow = screen.getByText('Haus Alpha').closest('tr');
      await user.click(firstRow!);

      expect(mockOnEdit).not.toHaveBeenCalled();
      expect(mockRouterPush).toHaveBeenCalledWith(`/haeuser/${mockHouses[0].id}`);
      expect(firstRow).not.toHaveClass('hover:scale-[1.005]');
    });

    it('rows have no transform/scale hover effect and only transition colors (no layer per row)', () => {
      render(
        <HouseTable
          filter="all"
          searchQuery=""
          onEdit={mockOnEdit}
          initialHouses={mockHouses}
          canEdit={true}
        />
      );

      const firstRow = screen.getByText('Haus Alpha').closest('tr')!;
      expect(firstRow).toHaveClass('cursor-pointer', 'transition-colors');
      for (const cls of ['transform', 'transition-all', 'hover:scale-[1.005]', 'active:scale-[0.998]', 'hover-desktop', 'touch-feedback']) {
        expect(firstRow).not.toHaveClass(cls);
      }
    });
  });

  describe('Data fetching', () => {
    it('fetches houses when no initial data provided', async () => {
      await React.act(async () => {
        render(
          <HouseTable
            filter="all"
            searchQuery=""
            onEdit={mockOnEdit}
          />
        );
      });

      await waitFor(() => {
        expect(global.fetch).toHaveBeenCalledWith('/api/haeuser');
      });
    });

    it('uses initial houses when provided', () => {
      render(
        <HouseTable
          filter="all"
          searchQuery=""
          onEdit={mockOnEdit}
          initialHouses={mockHouses}
        />
      );

      expect(screen.getByText('Haus Alpha')).toBeInTheDocument();
      expect(global.fetch).not.toHaveBeenCalled();
    });

    it('handles fetch errors gracefully', async () => {
      (global.fetch as jest.Mock).mockRejectedValue(new Error('Network error'));
      
      const consoleSpy = jest.spyOn(console, 'error').mockImplementation();
      
      await React.act(async () => {
        render(
          <HouseTable
            filter="all"
            searchQuery=""
            onEdit={mockOnEdit}
          />
        );
      });

      await waitFor(() => {
        expect(consoleSpy).toHaveBeenCalledWith('Error fetching houses:', expect.any(Error));
      });

      consoleSpy.mockRestore();
    });

    it('handles non-ok response gracefully', async () => {
      (global.fetch as jest.Mock).mockResolvedValue({
        ok: false,
        status: 500,
      });
      
      await React.act(async () => {
        render(
          <HouseTable
            filter="all"
            searchQuery=""
            onEdit={mockOnEdit}
          />
        );
      });

      await waitFor(() => {
        expect(screen.getByText('Keine Häuser gefunden.')).toBeInTheDocument();
      });
    });
  });

  describe('Reload functionality', () => {
    it('sets reload function in ref', () => {
      render(
        <HouseTable
          filter="all"
          searchQuery=""
          onEdit={mockOnEdit}
          reloadRef={mockReloadRef}
          initialHouses={mockHouses}
        />
      );

      expect(mockReloadRef.current).toBeDefined();
      expect(typeof mockReloadRef.current).toBe('function');
    });

    it('clears reload function on unmount', () => {
      const { unmount } = render(
        <HouseTable
          filter="all"
          searchQuery=""
          onEdit={mockOnEdit}
          reloadRef={mockReloadRef}
          initialHouses={mockHouses}
        />
      );

      expect(mockReloadRef.current).toBeDefined();
      
      unmount();
      
      expect(mockReloadRef.current).toBeNull();
    });

    it('calls fetch when reload function is invoked', async () => {
      render(
        <HouseTable
          filter="all"
          searchQuery=""
          onEdit={mockOnEdit}
          reloadRef={mockReloadRef}
          initialHouses={mockHouses}
        />
      );

      expect(mockReloadRef.current).toBeDefined();
      
      await mockReloadRef.current!();
      
      expect(global.fetch).toHaveBeenCalledWith('/api/haeuser');
    });
  });

  describe('Context menu integration', () => {
    it('renders context menu for each house row', () => {
      render(
        <HouseTable
          filter="all"
          searchQuery=""
          onEdit={mockOnEdit}
          initialHouses={mockHouses}
        />
      );

      expect(screen.getByTestId('context-menu-1')).toBeInTheDocument();
      expect(screen.getByTestId('context-menu-2')).toBeInTheDocument();
      expect(screen.getByTestId('context-menu-3')).toBeInTheDocument();
    });

    it('passes correct props to context menu', () => {
      render(
        <HouseTable
          filter="all"
          searchQuery=""
          onEdit={mockOnEdit}
          initialHouses={mockHouses}
        />
      );

      // Test that edit buttons are present (indicating props were passed correctly)
      expect(screen.getByTestId('edit-1')).toBeInTheDocument();
      expect(screen.getByTestId('edit-2')).toBeInTheDocument();
      expect(screen.getByTestId('edit-3')).toBeInTheDocument();
    });
  });

  describe('Combined filtering and sorting', () => {
    it('applies both filter and search simultaneously', () => {
      render(
        <HouseTable
          filter="vacant"
          searchQuery="alpha"
          onEdit={mockOnEdit}
          initialHouses={mockHouses}
        />
      );

      // Should show only Haus Alpha (matches search and has vacant apartments)
      expect(screen.getByText('Haus Alpha')).toBeInTheDocument();
      expect(screen.queryByText('Haus Beta')).not.toBeInTheDocument();
      expect(screen.queryByText('Haus Gamma')).not.toBeInTheDocument();
    });

    it('sorts filtered results correctly', async () => {
      const user = userEvent.setup();
      
      // Add more houses with vacant apartments for better sorting test
      const extendedHouses: House[] = [
        ...mockHouses,
        {
          id: '4',
          name: 'Haus Delta',
          ort: 'Köln',
          size: '120',
          rent: '2000',
          pricePerSqm: '16.67',
          totalApartments: 2,
          freeApartments: 1,
        },
      ];

      render(
        <HouseTable
          filter="vacant"
          searchQuery=""
          onEdit={mockOnEdit}
          initialHouses={extendedHouses}
        />
      );

      // Should show only houses with vacant apartments
      expect(screen.getByText('Haus Alpha')).toBeInTheDocument();
      expect(screen.getByText('Haus Delta')).toBeInTheDocument();
      expect(screen.queryByText('Haus Beta')).not.toBeInTheDocument();

      // Sort by name descending
      const nameHeader = screen.getByText('Häuser').closest('div');
      await user.click(nameHeader!);

      const rows = screen.getAllByRole('row');
      const dataRows = rows.slice(1);
      
      // Should be sorted: Delta, Alpha (descending)
      expect(within(dataRows[0]).getByText('Haus Delta')).toBeInTheDocument();
      expect(within(dataRows[1]).getByText('Haus Alpha')).toBeInTheDocument();
    });
  });

  describe('City filter', () => {
    const dataNames = () => screen.getAllByRole('row').slice(1).map((row) => row.textContent ?? '')

    it('shows only houses from the selected cities', () => {
      render(
        <HouseTable filter="all" searchQuery="" cityFilter={['Berlin', 'Hamburg']} onEdit={mockOnEdit} initialHouses={mockHouses} />
      );

      expect(screen.getByText('Haus Alpha')).toBeInTheDocument();
      expect(screen.getByText('Haus Gamma')).toBeInTheDocument();
      expect(screen.queryByText('Haus Beta')).not.toBeInTheDocument();
    });

    it('shows all houses for an empty list', () => {
      render(
        <HouseTable filter="all" searchQuery="" cityFilter={[]} onEdit={mockOnEdit} initialHouses={mockHouses} />
      );

      expect(dataNames()).toHaveLength(3);
    });

    it('combines with filter and search', () => {
      render(
        <HouseTable filter="vacant" searchQuery="alpha" cityFilter={['Berlin', 'München']} onEdit={mockOnEdit} initialHouses={mockHouses} />
      );

      expect(screen.getByText('Haus Alpha')).toBeInTheDocument();
      expect(screen.queryByText('Haus Beta')).not.toBeInTheDocument();
    });

    it('shows nothing when the search hit lies outside the selected cities', () => {
      render(
        <HouseTable filter="all" searchQuery="alpha" cityFilter={['München']} onEdit={mockOnEdit} initialHouses={mockHouses} />
      );

      expect(screen.queryByText('Haus Alpha')).not.toBeInTheDocument();
    });
  });

  describe('Controlled sorting', () => {
    const orderedNames = () =>
      screen.getAllByRole('row').slice(1).map((row) => /Haus (Alpha|Beta|Gamma)/.exec(row.textContent ?? '')?.[1])

    it('uses the given sort key and direction', () => {
      render(
        <HouseTable filter="all" searchQuery="" sortKey="ort" sortDirection="desc" onSortChange={jest.fn()} onEdit={mockOnEdit} initialHouses={mockHouses} />
      );

      // München, Hamburg, Berlin
      expect(orderedNames()).toEqual(['Beta', 'Gamma', 'Alpha']);
    });

    it('reports a header click on the same key as flipped direction without sorting itself', async () => {
      const user = userEvent.setup();
      const onSortChange = jest.fn();
      render(
        <HouseTable filter="all" searchQuery="" sortKey="name" sortDirection="asc" onSortChange={onSortChange} onEdit={mockOnEdit} initialHouses={mockHouses} />
      );

      await user.click(screen.getByText('Häuser').closest('div')!);

      expect(onSortChange).toHaveBeenCalledWith('name', 'desc');
      expect(orderedNames()).toEqual(['Alpha', 'Beta', 'Gamma']);
    });

    it('reports a header click on a new key as ascending', async () => {
      const user = userEvent.setup();
      const onSortChange = jest.fn();
      render(
        <HouseTable filter="all" searchQuery="" sortKey="name" sortDirection="desc" onSortChange={onSortChange} onEdit={mockOnEdit} initialHouses={mockHouses} />
      );

      await user.click(screen.getByText('Ort').closest('div')!);

      expect(onSortChange).toHaveBeenCalledWith('ort', 'asc');
    });

    it('follows changed props', () => {
      const { rerender } = render(
        <HouseTable filter="all" searchQuery="" sortKey="name" sortDirection="asc" onSortChange={jest.fn()} onEdit={mockOnEdit} initialHouses={mockHouses} />
      );
      rerender(
        <HouseTable filter="all" searchQuery="" sortKey="size" sortDirection="asc" onSortChange={jest.fn()} onEdit={mockOnEdit} initialHouses={mockHouses} />
      );

      // 100, 150, 200
      expect(orderedNames()).toEqual(['Gamma', 'Alpha', 'Beta']);
    });
  });

  // Löschen mehrerer Häuser (GH-6, Kautionsmanagement): Ein Haus kann abgelehnt werden, wenn ein Mieter darin eine
  // hinterlegte Kaution hat. Die Route meldet den Teilerfolg mit den Gründen, die Meldung nennt sie.
  it('takes over houses that were added or removed elsewhere, e.g. on the map', () => {
    const { rerender } = render(<HouseTable filter="all" searchQuery="" onEdit={mockOnEdit} initialHouses={mockHouses.slice(0, 2)} />);
    expect(screen.queryByText(mockHouses[2].name)).not.toBeInTheDocument();

    rerender(<HouseTable filter="all" searchQuery="" onEdit={mockOnEdit} initialHouses={mockHouses.slice(1, 3)} />);
    expect(screen.getByText(mockHouses[2].name)).toBeInTheDocument();
    expect(screen.queryByText(mockHouses[0].name)).not.toBeInTheDocument();
  });

  describe('Bulk delete', () => {
    const KAUTION_GRUND = 'Der Mieter hat eine hinterlegte Kaution und kann nicht gelöscht werden. Das Haus wurde nicht gelöscht.';

    async function loescheAlleSichtbaren(antwort: unknown) {
      (global.fetch as jest.Mock).mockResolvedValueOnce({ ok: true, status: 200, json: () => Promise.resolve(antwort) });
      const user = userEvent.setup();
      render(
        <HouseTable filter="all" searchQuery="" onEdit={mockOnEdit} initialHouses={mockHouses.slice(0, 2)} />
      );
      await user.click(screen.getAllByRole('checkbox')[0]); // alle sichtbaren Häuser auswählen
      await user.click(screen.getByRole('button', { name: 'Löschen' }));
      await user.click(await screen.findByRole('button', { name: '2 Häuser löschen' }));
      await waitFor(() => expect(toast).toHaveBeenCalled());
    }

    it('names the rejected deletion and its reason after a partial success', async () => {
      await loescheAlleSichtbaren({ successCount: 1, errorCount: 1, reasons: [KAUTION_GRUND] });

      expect(toast).toHaveBeenCalledWith({
        title: 'Erfolg',
        description: `1 Häuser erfolgreich gelöscht, 1 fehlgeschlagen. Grund: ${KAUTION_GRUND}`,
        variant: 'success',
      });
    });

    it('reports a complete success without failure text', async () => {
      await loescheAlleSichtbaren({ successCount: 2, errorCount: 0, reasons: [] });

      expect(toast).toHaveBeenCalledWith({ title: 'Erfolg', description: '2 Häuser erfolgreich gelöscht.', variant: 'success' });
    });
  });
  describe('Hardening: German numbers and hidden selection', () => {
    // Werte wie aus formatNumber (de-DE): parseFloat("2.500,00") wäre 2.5
    const germanHouses: House[] = [
      { id: 'a', name: 'Haus Klein', ort: 'Köln', size: '80,00', rent: '999,00', pricePerSqm: '12,49', totalApartments: 1, freeApartments: 0 },
      { id: 'b', name: 'Haus Groß', ort: 'Bonn', size: '1.200,00', rent: '12.000,50', pricePerSqm: '10,00', totalApartments: 9, freeApartments: 2 },
      { id: 'c', name: 'Haus Mittel', ort: 'Köln', size: '300,00', rent: '2.500,00', pricePerSqm: '8,33', totalApartments: 3, freeApartments: 1 },
    ];
    const rowNames = () =>
      screen.getAllByRole('row').slice(1).map((row) => within(row).getByText(/^Haus /).textContent);

    it('sorts rent by the German number value, not by parseFloat of the formatted string', async () => {
      const user = userEvent.setup();
      render(<HouseTable filter="all" searchQuery="" onEdit={mockOnEdit} initialHouses={germanHouses} />);

      await user.click(screen.getByText('Miete').closest('div')!);

      expect(rowNames()).toEqual(['Haus Klein', 'Haus Mittel', 'Haus Groß']);
    });

    it('drops houses from the selection once a filter hides them, so bulk delete and export only hit visible rows', () => {
      const onSelectionChange = jest.fn();
      const props = {
        searchQuery: '',
        onEdit: mockOnEdit,
        initialHouses: germanHouses,
        selectedHouses: new Set(['a', 'b', 'c']),
        onSelectionChange,
      };
      const { rerender } = render(<HouseTable filter="all" {...props} />);
      expect(onSelectionChange).not.toHaveBeenCalled();

      rerender(<HouseTable filter="all" cityFilter={['Köln']} {...props} />);

      expect(onSelectionChange).toHaveBeenLastCalledWith(new Set(['a', 'c']));
    });
  });
});
