import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { CloudStorage } from '@/components/cloud-storage/cloud-storage'
import { useCloudStorageStore } from '@/hooks/use-cloud-storage-store'

/**
 * A folder that could not be loaded (refused by the database, missing, technical error) is shown as an error and
 * never as an empty folder with upload / create actions. Children and data hooks are mocks, data is synthetic.
 */

const mockToast = jest.fn()
jest.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: mockToast }) }))

const mockOpenUploadModal = jest.fn()
const mockOpenCreateFolderModal = jest.fn()
const mockOpenCreateFileModal = jest.fn()
jest.mock('@/hooks/use-modal-store', () => {
  const state = () => ({
    openUploadModal: mockOpenUploadModal,
    openCreateFolderModal: mockOpenCreateFolderModal,
    openCreateFileModal: mockOpenCreateFileModal,
  })
  const useModalStore = Object.assign(() => state(), { getState: state })
  return { useModalStore }
})

let mockNavigationError: string | null = null
const mockNavigate = jest.fn()
jest.mock('@/lib/navigation-controller', () => ({
  useNavigation: () => ({
    isNavigating: false,
    error: mockNavigationError,
    navigate: mockNavigate,
    cancelAll: jest.fn(),
    stats: { retryCount: 0 },
    clearError: jest.fn(),
  }),
}))

jest.mock('@/hooks/use-storage-usage', () => ({
  useStorageUsage: () => ({ usage: 0, limit: 1000, isLoading: false, refresh: jest.fn() }),
}))
jest.mock('@/hooks/use-user-profile', () => ({ useUserProfile: () => ({ user: null }) }))
jest.mock('@/hooks/use-cloud-storage-navigation', () => ({ useCloudStorageNavigationStore: jest.fn() }))
jest.mock('@/lib/file-loader', () => ({ cancelAllPendingLoads: jest.fn() }))
jest.mock('@/lib/posthog-logger', () => ({ posthogLogger: { info: jest.fn(), warn: jest.fn(), error: jest.fn() } }))
jest.mock('@/components/cloud-storage/storage-loading-states', () => ({ FileGridSkeleton: () => <div>skeleton</div> }))
jest.mock('@/components/cloud-storage/cloud-storage-item-card', () => ({
  CloudStorageItemCard: ({ item, onSelect }: any) => (
    <div data-testid="card">
      <span>{item.name}</span>
      <button onClick={() => onSelect(true)}>select-{item.name}</button>
    </div>
  ),
}))
jest.mock('@/components/cloud-storage/cloud-storage-rail', () => ({ CloudStorageRail: () => null }))
jest.mock('@/components/cloud-storage/cloud-storage-add-button', () => ({
  CloudStorageAddButton: ({ onUpload, onCreateFolder, onCreateFile, disabled, disabledMessage }: any) => (
    <div>
      <button onClick={onUpload}>quick-upload</button>
      <button onClick={onCreateFolder}>quick-create-folder</button>
      <button onClick={onCreateFile}>quick-create-file</button>
      <span data-testid="upload-disabled">{String(disabled)}</span>
      <span data-testid="disabled-message">{disabledMessage}</span>
    </div>
  ),
}))

const ORG = 'org1'
const PATH = `org_${ORG}/shared/haus-a`
const REFUSED = 'Dieser Ordner ist nicht verfügbar oder Sie haben keine Berechtigung dafür.'

function renderStorage(props: Partial<React.ComponentProps<typeof CloudStorage>> = {}) {
  return render(<CloudStorage userId="u1" orgId={ORG} initialPath={PATH} {...props} />)
}

beforeEach(() => {
  jest.clearAllMocks()
  mockNavigationError = null
})

describe('CloudStorage: a folder that failed to load', () => {
  it('shows the error instead of an empty folder, without any way to dismiss it into the empty state', () => {
    renderStorage({ initialError: REFUSED })

    expect(screen.getByText(REFUSED, { selector: 'p' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Erneut versuchen/ })).toBeInTheDocument()
    expect(screen.queryByText(/Fehler ignorieren/)).not.toBeInTheDocument()
    expect(screen.queryByText('Noch keine Dateien')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Dateien hochladen/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Ordner erstellen/ })).not.toBeInTheDocument()
  })

  it('does not open upload, create folder or create file for a refused folder (add menu, drop)', () => {
    const { container } = renderStorage({ initialError: REFUSED })

    for (const name of ['quick-upload', 'quick-create-folder', 'quick-create-file']) {
      fireEvent.click(screen.getByText(name))
    }
    // Dateien auf den Arbeitsbereich ziehen
    fireEvent.drop(container.firstElementChild as Element, {
      dataTransfer: { types: ['Files'], files: [new File(['x'], 'a.pdf')] },
    })

    expect(mockOpenUploadModal).not.toHaveBeenCalled()
    expect(mockOpenCreateFolderModal).not.toHaveBeenCalled()
    expect(mockOpenCreateFileModal).not.toHaveBeenCalled()
    expect(mockToast).toHaveBeenCalledWith(expect.objectContaining({ description: REFUSED, variant: 'destructive' }))
    // only the reason is shown, never "wird hochgeladen"
    expect(mockToast).not.toHaveBeenCalledWith(expect.objectContaining({ description: expect.stringContaining('hochgeladen') }))
    expect(screen.getByTestId('upload-disabled')).toHaveTextContent('true')
    expect(screen.getByTestId('disabled-message')).toHaveTextContent(REFUSED)
  })

  it('treats a navigation error the same way', () => {
    mockNavigationError = 'Navigation timeout'
    renderStorage()

    expect(screen.getByText('Navigation timeout', { selector: 'p' })).toBeInTheDocument()
    fireEvent.click(screen.getByText('quick-upload'))
    expect(mockOpenUploadModal).not.toHaveBeenCalled()
  })

  it('keeps writing possible and shows the empty state for a folder that loaded without error', () => {
    renderStorage()

    expect(screen.getByText('Noch keine Dateien')).toBeInTheDocument()
    fireEvent.click(screen.getByText('quick-upload'))
    expect(mockOpenUploadModal).toHaveBeenCalled()
    expect(screen.getByTestId('upload-disabled')).toHaveTextContent('false')
  })

  it('follows a new server-side result: the error of the props appears and disappears with them', () => {
    // The pages key the component by path and error (one reset mechanism): a new result is a new instance
    const keyed = (path: string, error?: string) => (
      <CloudStorage key={`${path}\n${error ?? ''}`} userId="u1" orgId={ORG} initialPath={path} initialError={error} />
    )
    const { rerender } = render(keyed(PATH))
    expect(screen.queryByText(REFUSED, { selector: 'p' })).not.toBeInTheDocument()

    rerender(keyed(`${PATH}/gesperrt`, REFUSED))
    expect(screen.getByText(REFUSED, { selector: 'p' })).toBeInTheDocument()

    // same folder, other result (e.g. after router.refresh)
    rerender(keyed(`${PATH}/gesperrt`))
    expect(screen.queryByText(REFUSED, { selector: 'p' })).not.toBeInTheDocument()

    rerender(keyed(`${PATH}/offen`))
    expect(screen.queryByText(REFUSED, { selector: 'p' })).not.toBeInTheDocument()
  })

  it('a refused folder does not keep the files of the previous folder in the global store', () => {
    const previous = [{ name: 'alt.pdf', id: 'x', updated_at: '', created_at: '', last_accessed_at: '', metadata: {}, size: 1 }]
    const first = render(<CloudStorage key="a" userId="u1" orgId={ORG} initialPath={PATH} initialFiles={previous} />)
    expect(useCloudStorageStore.getState().files).toHaveLength(1)
    first.unmount()

    render(<CloudStorage key="b" userId="u1" orgId={ORG} initialPath={`${PATH}/gesperrt`} initialFiles={[]} initialFolders={[]} initialError={REFUSED} />)

    expect(useCloudStorageStore.getState().files).toEqual([])
    expect(useCloudStorageStore.getState().folders).toEqual([])
  })

  it('a successful reload clears the error', async () => {
    mockNavigate.mockResolvedValue({ success: true, data: { files: [], folders: [], breadcrumbs: [], totalSize: 0 } })
    renderStorage({ initialError: REFUSED })

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Erneut versuchen/ }))
    })

    expect(screen.queryByText(REFUSED, { selector: 'p' })).not.toBeInTheDocument()
  })
})


describe('CloudStorage: Layout mit Top-Bar, Filter, Sortierung und Auswahl', () => {
  const file = (name: string, size: number, updated: string) => ({
    name, id: name, size, updated_at: updated, created_at: updated, last_accessed_at: updated, metadata: {},
  })
  const FILES = [
    file('b-bericht.pdf', 300, '2020-01-02T00:00:00Z'),
    file('a-foto.png', 100, '2020-01-03T00:00:00Z'),
    file('c-notiz.txt', 200, '2020-01-01T00:00:00Z'),
  ]
  const FOLDERS = [{ name: 'Verträge', path: `${PATH}/Verträge`, type: 'storage' as const, isEmpty: true, children: [], fileCount: 0 }]
  const cardNames = () => screen.getAllByTestId('card').map((card) => card.querySelector('span')?.textContent)

  it('shows the folder path as breadcrumb in the top bar and loads a folder on a plain click without a page change', async () => {
    mockNavigate.mockResolvedValue({ success: true, data: { files: [], folders: [], breadcrumbs: [], totalSize: 0 } })
    const rootPath = `org_${ORG}`
    renderStorage({
      initialBreadcrumbs: [
        { name: 'Cloud Storage', path: rootPath, type: 'root' },
        { name: 'Gemeinsam', path: `${rootPath}/shared`, type: 'category' },
      ],
      initialPath: `${rootPath}/shared`,
    })

    const bar = screen.getByRole('banner')
    expect(within(bar).getByText('Gemeinsam')).toHaveAttribute('aria-current', 'page')
    const rootLink = within(bar).getByRole('link', { name: 'Cloud Storage' })
    expect(rootLink).toHaveAttribute('href', '/dateien')

    await act(async () => {
      fireEvent.click(rootLink)
    })
    expect(mockNavigate).toHaveBeenCalledWith(rootPath)
  })

  it('has no card header, summary cards or heading above the content', () => {
    renderStorage({ initialFiles: FILES })

    expect(screen.queryByText('Verwalten Sie hier alle Ihre Dateien und Ordner')).not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { level: 1 })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Filter' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Sortiert nach Name/ })).toBeInTheDocument()
  })

  it('sorts by name first, then by the chosen key with its usual direction and by the chosen direction', async () => {
    const user = userEvent.setup()
    renderStorage({ initialFiles: FILES })
    expect(cardNames()).toEqual(['a-foto.png', 'b-bericht.pdf', 'c-notiz.txt'])

    await user.click(screen.getByRole('button', { name: /Sortiert nach Name/ }))
    await user.click(await screen.findByRole('menuitemradio', { name: 'Größe' }))
    expect(cardNames()).toEqual(['b-bericht.pdf', 'c-notiz.txt', 'a-foto.png'])

    await user.click(screen.getByRole('button', { name: /Sortiert nach Größe/ }))
    await user.click(await screen.findByRole('menuitemradio', { name: 'Aufsteigend' }))
    expect(cardNames()).toEqual(['a-foto.png', 'c-notiz.txt', 'b-bericht.pdf'])
  })

  it('filters by category from the filter menu and keeps folders only where they belong', async () => {
    const user = userEvent.setup()
    renderStorage({ initialFiles: FILES, initialFolders: FOLDERS })
    expect(cardNames()).toEqual(['Verträge', 'a-foto.png', 'b-bericht.pdf', 'c-notiz.txt'])

    await user.click(screen.getByRole('button', { name: 'Filter' }))
    await user.click(await screen.findByRole('menuitemcheckbox', { name: /Bilder/ }))
    expect(cardNames()).toEqual(['a-foto.png'])

    await user.click(screen.getByRole('menuitemcheckbox', { name: /Ordner/ }))
    expect(cardNames()).toEqual(['Verträge'])
  })

  it('shows the selection pill for the selection, clears it and asks before deleting', async () => {
    const user = userEvent.setup()
    renderStorage({ initialFiles: FILES })
    expect(screen.queryByRole('toolbar', { name: 'Aktionen für die Auswahl' })).not.toBeInTheDocument()

    await user.click(screen.getByText('select-a-foto.png'))
    const pill = screen.getByRole('toolbar', { name: 'Aktionen für die Auswahl' })
    expect(pill).toHaveTextContent('1 Element ausgewählt')
    expect(within(pill).getByRole('button', { name: 'Herunterladen' })).toBeInTheDocument()

    await user.click(within(pill).getByRole('button', { name: 'Löschen (1)' }))
    expect(await screen.findByText('Löschen bestätigen')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Abbrechen' }))

    await user.click(within(pill).getByRole('button', { name: 'Auswahl aufheben' }))
    expect(screen.queryByRole('toolbar', { name: 'Aktionen für die Auswahl' })).not.toBeInTheDocument()
  })

  it('drops hidden items from the selection when a category filter hides them (pill and delete count match what is shown)', async () => {
    const user = userEvent.setup()
    renderStorage({ initialFiles: FILES })

    await user.click(screen.getByText('select-a-foto.png'))
    await user.click(screen.getByText('select-b-bericht.pdf'))
    expect(screen.getByRole('toolbar', { name: 'Aktionen für die Auswahl' })).toHaveTextContent('2 Elemente ausgewählt')

    await user.click(screen.getByRole('button', { name: 'Filter' }))
    await user.click(await screen.findByRole('menuitemcheckbox', { name: /Bilder/ }))
    await user.keyboard('{Escape}') // Filtermenü schließen (macht den Rest der Seite sonst aria-hidden)

    const pill = screen.getByRole('toolbar', { name: 'Aktionen für die Auswahl' })
    expect(pill).toHaveTextContent('1 Element ausgewählt')
    expect(within(pill).getByRole('button', { name: 'Löschen (1)' })).toBeInTheDocument()
  })

  it('takes dropped files in the whole work area and opens the upload dialog with them', () => {
    const { container } = renderStorage({ initialFiles: FILES })
    const dropped = new File(['x'], 'neu.pdf')

    fireEvent.drop(container.firstElementChild as Element, { dataTransfer: { types: ['Files'], files: [dropped] } })

    expect(mockOpenUploadModal).toHaveBeenCalledWith(PATH, expect.any(Function), [dropped])
  })

  it('ignores drags that carry no files (e.g. text)', () => {
    const { container } = renderStorage()

    fireEvent.drop(container.firstElementChild as Element, { dataTransfer: { types: ['text/plain'], files: [] } })

    expect(mockOpenUploadModal).not.toHaveBeenCalled()
  })
})
