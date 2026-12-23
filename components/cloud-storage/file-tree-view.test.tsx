import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { FileTreeView } from '@/components/cloud-storage/file-tree-view'
import { useCloudStorageStore } from '@/hooks/use-cloud-storage-store'
import { usePropertyHierarchy } from '@/hooks/use-property-hierarchy'
import { useFolderNavigation } from '@/components/common/navigation-interceptor'

// Mock the hooks
jest.mock('@/hooks/use-cloud-storage-store')
jest.mock('@/hooks/use-property-hierarchy')
jest.mock('@/components/common/navigation-interceptor')

const mockUseCloudStorageStore = useCloudStorageStore as jest.MockedFunction<typeof useCloudStorageStore>
const mockUsePropertyHierarchy = usePropertyHierarchy as jest.MockedFunction<typeof usePropertyHierarchy>
const mockUseFolderNavigation = useFolderNavigation as jest.MockedFunction<typeof useFolderNavigation>

describe('FileTreeView', () => {
  const mockNavigateToPath = jest.fn()
  const mockSetBreadcrumbs = jest.fn()
  const mockSetFolders = jest.fn()
  const mockHandleFolderClick = jest.fn()

  beforeEach(() => {
    jest.clearAllMocks()
    
    mockUseFolderNavigation.mockReturnValue({
      handleFolderClick: mockHandleFolderClick,
      isNavigating: false,
      pathToHref: jest.fn((path) => `/dateien/${path.replace(/^user_[^/]+\/?/, '')}`)
    })
    
    // The component reads single fields through selectors: apply the selector to the fake state
    const storeState = {
      currentPath: 'org_org-1',
      navigateToPath: mockNavigateToPath,
      setBreadcrumbs: mockSetBreadcrumbs,
      folders: [],
      setFolders: mockSetFolders,
      breadcrumbs: [],
      files: [],
      isLoading: false,
      error: null,
      errorKind: null,
      uploadQueue: [],
      isUploading: false,
      previewFile: null,
      isPreviewOpen: false,
      setFiles: jest.fn(),
      setLoading: jest.fn(),
      setError: jest.fn(),
      addToUploadQueue: jest.fn(),
      updateUploadProgress: jest.fn(),
      updateUploadStatus: jest.fn(),
      removeFromUploadQueue: jest.fn(),
      clearUploadQueue: jest.fn(),
      setUploading: jest.fn(),
      openPreview: jest.fn(),
      closePreview: jest.fn(),
      reset: jest.fn(),
      refreshCurrentPath: jest.fn(),
    }
    mockUseCloudStorageStore.mockImplementation(((selector?: (state: typeof storeState) => unknown) =>
      selector ? selector(storeState) : storeState) as unknown as typeof useCloudStorageStore)
  })

  it('renders loading state', () => {
    mockUsePropertyHierarchy.mockReturnValue({
      houses: [],
      apartments: [],
      tenants: [],
      isLoading: true,
      error: null,
      errorKind: null,
      refetch: jest.fn(),
    })

    render(<FileTreeView orgId="org-1" userId="user-1" />)
    
    expect(document.querySelector('.animate-pulse')).toBeInTheDocument()
  })

  it('shows the loading state in the shape of the loaded tree (32 px toolbar, then 32 px rows)', () => {
    mockUsePropertyHierarchy.mockReturnValue({
      houses: [],
      apartments: [],
      tenants: [],
      isLoading: true,
      error: null,
      errorKind: null,
      refetch: jest.fn(),
    })

    const { container } = render(<FileTreeView orgId="org-1" userId="user-1" />)

    // Toolbar row: search field and the two buttons are 32 px high like the real ones
    const toolbar = container.firstElementChild!.firstElementChild as HTMLElement
    expect(toolbar.children).toHaveLength(3)
    expect(toolbar.firstElementChild).toHaveClass('h-8', 'flex-1', 'rounded-full')
    expect(toolbar.lastElementChild).toHaveClass('size-8')
    const rows = container.querySelectorAll('.h-8.items-center.px-2')
    expect(rows).toHaveLength(4)
    expect(container.firstElementChild).toHaveAttribute('aria-hidden', 'true')
  })

  it('renders error state with a retry that reloads the hierarchy', () => {
    const refetch = jest.fn()
    mockUsePropertyHierarchy.mockReturnValue({
      houses: [],
      apartments: [],
      tenants: [],
      isLoading: false,
      error: 'Failed to load data',
      errorKind: 'load',
      refetch,
    })

    render(<FileTreeView orgId="org-1" userId="user-1" />)
    
    expect(screen.getByText('Fehler beim Laden der Ordnerstruktur')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Erneut versuchen' }))
    expect(refetch).toHaveBeenCalledTimes(1)
  })

  it('names a failed permission check of the server (retry helps) instead of the generic error, with the same retry', () => {
    const refetch = jest.fn()
    mockUsePropertyHierarchy.mockReturnValue({
      houses: [],
      apartments: [],
      tenants: [],
      isLoading: false,
      error: 'Permission check failed',
      errorKind: 'permission-check',
      refetch,
    })

    render(<FileTreeView orgId="org-1" userId="user-1" />)

    expect(screen.getByText(/Berechtigungsprüfung ist vorübergehend fehlgeschlagen/)).toBeInTheDocument()
    expect(screen.queryByText('Fehler beim Laden der Ordnerstruktur')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Erneut versuchen' }))
    expect(refetch).toHaveBeenCalledTimes(1)
  })

  it('decides on the kind of the error, not on its text: a "load" error with that text keeps the generic message', () => {
    mockUsePropertyHierarchy.mockReturnValue({
      houses: [],
      apartments: [],
      tenants: [],
      isLoading: false,
      error: 'Permission check failed',
      errorKind: 'load',
      refetch: jest.fn(),
    })

    render(<FileTreeView orgId="org-1" userId="user-1" />)

    expect(screen.getByText('Fehler beim Laden der Ordnerstruktur')).toBeInTheDocument()
    expect(screen.queryByText(/Berechtigungsprüfung ist vorübergehend fehlgeschlagen/)).not.toBeInTheDocument()
  })

  it('renders tree structure with houses and apartments', async () => {
    mockUsePropertyHierarchy.mockReturnValue({
      houses: [
        { id: '1', name: 'Musterstraße 123', strasse: 'Musterstraße 123', ort: 'Berlin' }
      ],
      apartments: [
        { id: '1', name: 'Wohnung 1A', groesse: 50, miete: 800, haus_id: '1' }
      ],
      tenants: [
        { id: '1', name: 'Max Mustermann', wohnung_id: '1', einzug: '2023-01-01' }
      ],
      isLoading: false,
      error: null,
      errorKind: null,
      refetch: jest.fn(),
    })

    render(<FileTreeView orgId="org-1" userId="user-1" />)
    
    await waitFor(() => {
      expect(screen.getByText('Cloud Storage')).toBeInTheDocument()
      expect(screen.getByText('Gemeinsam')).toBeInTheDocument()
      expect(screen.getByText('Sonstiges')).toBeInTheDocument()
    })
  })

  it('expands and collapses nodes', async () => {
    mockUsePropertyHierarchy.mockReturnValue({
      houses: [
        { id: '1', name: 'Musterstraße 123', strasse: 'Musterstraße 123', ort: 'Berlin' }
      ],
      apartments: [
        { id: '1', name: 'Wohnung 1A', groesse: 50, miete: 800, haus_id: '1' }
      ],
      tenants: [],
      isLoading: false,
      error: null,
      errorKind: null,
      refetch: jest.fn(),
    })

    render(<FileTreeView orgId="org-1" userId="user-1" />)
    
    await waitFor(() => {
      expect(screen.getByText('Gemeinsam')).toBeInTheDocument()
    })

    // Click to expand Häuser
    const haeuserExpandButton = screen.getByText('Gemeinsam').parentElement?.querySelector('button')
    if (haeuserExpandButton) {
      fireEvent.click(haeuserExpandButton)
    }

    await waitFor(() => {
      expect(screen.getByText('Musterstraße 123')).toBeInTheDocument()
    })
  })

  it('navigates to selected path', async () => {
    mockUsePropertyHierarchy.mockReturnValue({
      houses: [
        { id: '1', name: 'Musterstraße 123', strasse: 'Musterstraße 123', ort: 'Berlin' }
      ],
      apartments: [],
      tenants: [],
      isLoading: false,
      error: null,
      errorKind: null,
      refetch: jest.fn(),
    })

    render(<FileTreeView orgId="org-1" userId="user-1" />)
    
    await waitFor(() => {
      expect(screen.getByText('Gemeinsam')).toBeInTheDocument()
    })

    // Click on Häuser
    fireEvent.click(screen.getByText('Gemeinsam'))

    expect(mockHandleFolderClick).toHaveBeenCalledWith('org_org-1/shared')
  })

  it('shows empty folder indicators', async () => {
    mockUsePropertyHierarchy.mockReturnValue({
      houses: [],
      apartments: [],
      tenants: [],
      isLoading: false,
      error: null,
      errorKind: null,
      refetch: jest.fn(),
    })

    render(<FileTreeView orgId="org-1" userId="user-1" />)
    
    await waitFor(() => {
      expect(screen.getByText('Sonstiges')).toBeInTheDocument()
    })

    // Sonstiges should show as empty
    const sonstigesElement = screen.getByText('Sonstiges').parentElement
    expect(sonstigesElement).toHaveTextContent('leer')
  })

  it('builds correct breadcrumbs for nested paths', async () => {
    mockUsePropertyHierarchy.mockReturnValue({
      houses: [
        { id: '1', name: 'Musterstraße 123', strasse: 'Musterstraße 123', ort: 'Berlin' }
      ],
      apartments: [
        { id: '1', name: 'Wohnung 1A', groesse: 50, miete: 800, haus_id: '1' }
      ],
      tenants: [
        { id: '1', name: 'Max Mustermann', wohnung_id: '1', einzug: '2023-01-01' }
      ],
      isLoading: false,
      error: null,
      errorKind: null,
      refetch: jest.fn(),
    })

    render(<FileTreeView orgId="org-1" userId="user-1" />)
    
    await waitFor(() => {
      expect(screen.getByText('Gemeinsam')).toBeInTheDocument()
    })

    // Click on Häuser to navigate there first
    fireEvent.click(screen.getByText('Gemeinsam'))

    // Verify that handleFolderClick was called with the correct path
    expect(mockHandleFolderClick).toHaveBeenCalledWith('org_org-1/shared')
  })

  describe('keyboard and rail usage', () => {
    const loaded = () =>
      mockUsePropertyHierarchy.mockReturnValue({
        houses: [{ id: '1', name: 'Haus A', strasse: 'Musterstraße 1', ort: 'Musterstadt' }],
        apartments: [],
        tenants: [],
        isLoading: false,
        error: null,
        errorKind: null,
        refetch: jest.fn(),
      })

    it('opens a folder with Enter and expands or collapses with the arrow keys', async () => {
      loaded()
      render(<FileTreeView orgId="org-1" userId="user-1" />)
      await waitFor(() => expect(screen.getByText('Gemeinsam')).toBeInTheDocument())

      const item = screen.getByRole('treeitem', { name: /Gemeinsam/ })
      fireEvent.keyDown(item, { key: 'Enter' })
      expect(mockHandleFolderClick).toHaveBeenCalledWith('org_org-1/shared')

      expect(item).toHaveAttribute('aria-expanded', 'false')
      fireEvent.keyDown(item, { key: 'ArrowRight' })
      expect(item).toHaveAttribute('aria-expanded', 'true')
      expect(screen.getByText('Haus A')).toBeInTheDocument()
      fireEvent.keyDown(item, { key: 'ArrowLeft' })
      expect(item).toHaveAttribute('aria-expanded', 'false')
    })

    it('hands the chosen folder to onFolderClick instead of the navigation interceptor', async () => {
      loaded()
      const onFolderClick = jest.fn()
      render(<FileTreeView orgId="org-1" userId="user-1" onFolderClick={onFolderClick} />)
      await waitFor(() => expect(screen.getByText('Gemeinsam')).toBeInTheDocument())

      fireEvent.click(screen.getByText('Gemeinsam'))

      expect(onFolderClick).toHaveBeenCalledWith('org_org-1/shared')
      expect(mockHandleFolderClick).not.toHaveBeenCalled()
    })
  })
})
