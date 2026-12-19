import { fireEvent, render, screen } from '@testing-library/react'
import { CloudStorageRail } from '@/components/cloud-storage/cloud-storage-rail'
import { STORAGE_HINT_CLASS } from '@/components/cloud-storage/storage-rail-classes'

// Ohne Shell rendert die SecondaryRail ihre Inhalte inline. Der Ordnerbaum lädt Daten, er ist hier ein Mock.
jest.mock('@/components/cloud-storage/file-tree-view', () => ({
  FileTreeView: ({ onFolderClick }: { onFolderClick: (path: string) => void }) => (
    <button onClick={() => onFolderClick('org_org1/shared')}>tree-folder</button>
  ),
}))

const COUNTS = { all: 7, folders: 2, images: 3, documents: 1, recent: 4 }

function renderRail(props: Partial<React.ComponentProps<typeof CloudStorageRail>> = {}) {
  const onNavigate = jest.fn()
  const onFilterChange = jest.fn()
  render(
    <CloudStorageRail
      orgId="org1"
      userId="u1"
      onNavigate={onNavigate}
      activeFilter="all"
      onFilterChange={onFilterChange}
      counts={COUNTS}
      fileCount={5}
      folderCount={2}
      totalSize={512 * 1024 * 1024}
      storageLimit={1024 * 1024 * 1024}
      {...props}
    />,
  )
  return { onNavigate, onFilterChange }
}

describe('CloudStorageRail', () => {
  it('shows the storage usage with its limit and the counts of the current folder', () => {
    renderRail()

    expect(screen.getByRole('heading', { name: 'Dokumente' })).toBeInTheDocument()
    expect(screen.getByText('512.00 MB')).toBeInTheDocument()
    expect(screen.getByRole('progressbar', { name: 'Speicherauslastung' })).toHaveAttribute('aria-valuenow', '50')
    expect(screen.getByText(/50 % von 1\.00 GB verwendet/)).toBeInTheDocument()
    expect(screen.getByText('Dateien im Ordner').nextElementSibling).toHaveTextContent('5')
    expect(screen.getByText('Ordner im Ordner').nextElementSibling).toHaveTextContent('2')
  })

  it('names a full storage and a plan without storage', () => {
    renderRail({ totalSize: 2 * 1024 * 1024 * 1024 })
    expect(screen.getByText('Speicherlimit erreicht')).toBeInTheDocument()
  })

  it('names a plan without storage', () => {
    renderRail({ storageLimit: 0, totalSize: 0 })
    expect(screen.getByText('Nicht verfügbar')).toBeInTheDocument()
    expect(screen.getByText('Speicher nicht im Tarif enthalten')).toBeInTheDocument()
  })

  it('shows only the label while the limit loads', () => {
    renderRail({ isLoadingLimit: true })
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument()
    expect(screen.queryByText('Nicht verfügbar')).not.toBeInTheDocument()
  })

  it.each([
    ['with limit and progress bar', {}],
    ['while the limit loads', { isLoadingLimit: true }],
    ['without storage in the plan', { storageLimit: 0, totalSize: 0 }],
    ['without a limit', { storageLimit: null }],
    ['at the limit', { totalSize: 2 * 1024 * 1024 * 1024 }],
  ])('keeps the hint of the storage stat at the same height %s (the limit arrives after hydration)', (_state, props) => {
    renderRail(props)

    // One hint box with min-h-7 (28 px = bar + gap + text line) in every state: the rail sections below do not move
    const hints = document.querySelectorAll('[class~="min-h-7"]')
    expect(hints).toHaveLength(1)
    expect(hints[0]).toHaveClass(...STORAGE_HINT_CLASS.split(' '))
    expect(hints[0].parentElement).toHaveClass('text-xs')
  })

  it('reserves the 20 px value line while the limit loads (a bare skeleton would be 4 px lower)', () => {
    renderRail({ isLoadingLimit: true })

    const value = document.querySelector('.animate-pulse.w-16') as HTMLElement
    expect(value.parentElement).toHaveClass('flex', 'h-5', 'items-center')
  })

  it('lists the categories with counts as quick filters; choosing the active one again clears it', () => {
    const { onFilterChange } = renderRail({ activeFilter: 'images' })

    const images = screen.getByRole('button', { name: /Bilder/ })
    expect(images).toHaveTextContent('3')
    expect(images).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: /^Alle/ })).toHaveTextContent('7')

    fireEvent.click(screen.getByRole('button', { name: /Dokumente/ }))
    expect(onFilterChange).toHaveBeenLastCalledWith('documents')

    fireEvent.click(images)
    expect(onFilterChange).toHaveBeenLastCalledWith('all')
  })

  it('hands a folder chosen in the tree to the page', () => {
    const { onNavigate } = renderRail()

    fireEvent.click(screen.getByText('tree-folder'))

    expect(onNavigate).toHaveBeenCalledWith('org_org1/shared')
  })
})
