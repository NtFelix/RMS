import { Profiler, type ProfilerOnRenderCallback } from 'react'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { CloudStorageItemCard } from '@/components/cloud-storage/cloud-storage-item-card'
import { useCloudStorageStore } from '@/hooks/use-cloud-storage-store'
import { useModalStore } from '@/hooks/use-modal-store'

// Echte Stores (nur Selektoren sind der Gegenstand): Rendern der Karte, Mount des Löschdialogs, keine Scale-/transition-all-Klassen.

// jest.setup.js ersetzt den Modal-Store global durch einen Mock: hier der echte
jest.mock('@/hooks/use-modal-store', () => jest.requireActual('@/hooks/use-modal-store'))
jest.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: jest.fn() }) }))
jest.mock('@/lib/storage-service', () => ({ createSignedUrl: jest.fn() }))
jest.mock('@/components/modals/delete-confirmation-dialog', () => ({
  DeleteConfirmationDialog: ({ isOpen }: { isOpen: boolean }) => <div data-testid="delete-dialog" data-open={String(isOpen)} />,
}))

const FILE = {
  name: 'zz-dateien-notiz.pdf',
  id: 'file-1',
  updated_at: '2023-01-01T00:00:00Z',
  created_at: '2023-01-01T00:00:00Z',
  last_accessed_at: '2023-01-01T00:00:00Z',
  metadata: {},
  size: 1024,
}

function renderCard(extra: Partial<React.ComponentProps<typeof CloudStorageItemCard>> = {}) {
  const onRender = jest.fn<ReturnType<ProfilerOnRenderCallback>, Parameters<ProfilerOnRenderCallback>>()
  render(
    <Profiler id="card" onRender={onRender}>
      <CloudStorageItemCard item={FILE} type="file" viewMode="grid" onOpen={jest.fn()} {...extra} />
    </Profiler>,
  )
  return onRender
}

describe('CloudStorageItemCard (Rendern)', () => {
  beforeEach(() => {
    useCloudStorageStore.setState({ currentPath: 'org_zz-dateien/ordner', isLoading: false, error: null })
  })

  it('does not re-render when unrelated fields of the stores change (one card per entry)', () => {
    const onRender = renderCard()
    const initial = onRender.mock.calls.length

    act(() => useCloudStorageStore.setState({ isLoading: true, error: 'fehler' }))
    expect(onRender).toHaveBeenCalledTimes(initial)
    act(() => useModalStore.setState({ isUploadModalOpen: true }))

    expect(onRender).toHaveBeenCalledTimes(initial)
  })

  it('re-renders when the current path of the store changes', () => {
    const onRender = renderCard()
    const initial = onRender.mock.calls.length

    act(() => useCloudStorageStore.setState({ currentPath: 'org_zz-dateien/anderer-ordner' }))

    expect(onRender.mock.calls.length).toBeGreaterThan(initial)
  })

  it('mounts the delete dialog only once it has been opened', () => {
    renderCard({ onDelete: jest.fn() })
    // Not mounted: one dialog per card would be mounted for every entry of the folder
    expect(screen.queryByTestId('delete-dialog')).not.toBeInTheDocument()

    fireEvent.contextMenu(screen.getByText('zz-dateien-notiz.pdf'))
    fireEvent.click(screen.getByText('Löschen'))

    expect(screen.getByTestId('delete-dialog')).toHaveAttribute('data-open', 'true')
  })

  it('has no scale hover and no transition-all (only the shadow changes on hover)', () => {
    const { container } = render(<CloudStorageItemCard item={FILE} type="file" viewMode="grid" onOpen={jest.fn()} />)

    expect(container.innerHTML).not.toMatch(/scale-/)
    expect(container.innerHTML).not.toContain('transition-all')
    expect(container.querySelector('.cursor-pointer')).toHaveClass('transition-shadow', 'hover:shadow-md')
  })
})
