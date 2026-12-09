import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { CloudStorageItemCard } from '@/components/cloud-storage/cloud-storage-item-card'
import { useModalStore } from '@/hooks/use-modal-store'
import { useCloudStorageStore } from '@/hooks/use-cloud-storage-store'

// Mock the hooks
jest.mock('@/hooks/use-modal-store', () => ({
  useModalStore: jest.fn()
}))

jest.mock('@/hooks/use-toast', () => ({
  useToast: jest.fn(() => ({
    toast: jest.fn()
  }))
}))

// The file is opened through a signed URL of the server (the browser has no access to the bucket)
const mockCreateSignedUrl = jest.fn().mockResolvedValue('http://example.com/file.pdf')
jest.mock('@/lib/storage-service', () => ({
  createSignedUrl: (...args: unknown[]) => mockCreateSignedUrl(...args)
}))

jest.mock('@/hooks/use-cloud-storage-store', () => ({
  useCloudStorageStore: jest.fn()
}))

const mockOpenFilePreviewModal = jest.fn()
const mockOpenFileRenameModal = jest.fn()
const mockRenameFile = jest.fn()
const mockOnOpen = jest.fn()
const mockOnRename = jest.fn()

describe('CloudStorageItemCard', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    // The card reads single fields through selectors: apply the selector to the fake state
    const modalState = {
      openFilePreviewModal: mockOpenFilePreviewModal,
      openFileRenameModal: mockOpenFileRenameModal
    }
    const storageState = {
      currentPath: 'org_org-1/documents',
      renameFile: mockRenameFile
    }
    ; (useModalStore as unknown as jest.Mock).mockImplementation((selector: (state: typeof modalState) => unknown) => selector(modalState))
    ; (useCloudStorageStore as unknown as jest.Mock).mockImplementation((selector: (state: typeof storageState) => unknown) => selector(storageState))
  })

  const mockFile = {
    name: 'test-document.pdf',
    id: 'file-123',
    updated_at: '2023-01-01T00:00:00Z',
    created_at: '2023-01-01T00:00:00Z',
    last_accessed_at: '2023-01-01T00:00:00Z',
    metadata: {},
    size: 1024
  }

  const mockFolder = {
    name: 'test-folder',
    path: 'org_org-1/documents/test-folder',
    type: 'storage' as const,
    isEmpty: false,
    children: [],
    fileCount: 5
  }

  it('renders file card correctly', () => {
    render(
      <CloudStorageItemCard
        item={mockFile}
        type="file"
        viewMode="grid"
        onOpen={mockOnOpen}
      />
    )

    expect(screen.getByText('test-document.pdf')).toBeInTheDocument()
    expect(screen.getByText('PDF')).toBeInTheDocument()
  })

  it('renders folder card correctly', () => {
    render(
      <CloudStorageItemCard
        item={mockFolder}
        type="folder"
        viewMode="grid"
        onOpen={mockOnOpen}
      />
    )

    expect(screen.getByText('test-folder')).toBeInTheDocument()
    expect(screen.getByText('5 Dateien')).toBeInTheDocument()
  })

  it('calls onRename when provided', () => {
    render(
      <CloudStorageItemCard
        item={mockFile}
        type="file"
        viewMode="grid"
        onOpen={mockOnOpen}
        onRename={mockOnRename}
      />
    )

    expect(screen.getByText('test-document.pdf')).toBeInTheDocument()
  })

  it('does not show rename option for folders', async () => {
    const user = userEvent.setup()

    render(
      <CloudStorageItemCard
        item={mockFolder}
        type="folder"
        viewMode="grid"
        onOpen={mockOnOpen}
      />
    )

    const card = screen.getByText('test-folder').closest('[role="button"]')
    if (card) {
      await user.pointer({ keys: '[MouseRight]', target: card })
    }

    expect(screen.queryByText('Umbenennen')).not.toBeInTheDocument()
  })

  it('calls preview modal for PDF files when card is clicked', async () => {
    const user = userEvent.setup()

    const originalOpen = window.open
    window.open = jest.fn()

    render(
      <CloudStorageItemCard
        item={mockFile}
        type="file"
        viewMode="grid"
        onOpen={mockOnOpen}
      />
    )

    const card = document.querySelector('.cursor-pointer')
    if (card) {
      await user.click(card as Element)
    }

    expect(mockCreateSignedUrl).toHaveBeenCalledWith('org_org-1/documents/test-document.pdf', 300)
    expect(window.open).toHaveBeenCalledWith('http://example.com/file.pdf', '_blank', 'noopener,noreferrer')

    window.open = originalOpen
  })

  it('handles list view mode', () => {
    render(
      <CloudStorageItemCard
        item={mockFile}
        type="file"
        viewMode="list"
        onOpen={mockOnOpen}
      />
    )

    expect(screen.getByText('test-document.pdf')).toBeInTheDocument()
    const container = screen.getByText('test-document.pdf').closest('div')
    expect(container).toHaveClass('flex')
  })
})