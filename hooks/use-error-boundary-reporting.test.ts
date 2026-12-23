import { renderHook } from '@testing-library/react'
import posthog from 'posthog-js'
import { useErrorBoundaryReporting } from '@/hooks/use-error-boundary-reporting'
import { reloadOnceForChunkError } from '@/lib/chunk-load-recovery'

jest.mock('posthog-js', () => ({
  __esModule: true,
  default: { captureException: jest.fn() },
}))

jest.mock('@/lib/chunk-load-recovery', () => ({
  ...jest.requireActual('@/lib/chunk-load-recovery'),
  reloadOnceForChunkError: jest.fn(),
}))

const mockCapture = posthog.captureException as jest.Mock
const mockReload = reloadOnceForChunkError as jest.Mock

describe('useErrorBoundaryReporting', () => {
  beforeEach(() => {
    jest.clearAllMocks()
  })

  it('meldet einen ChunkLoadError an PostHog markiert und lädt neu', () => {
    const error = new Error('Failed to load chunk /_next/static/chunks/abc.js')
    error.name = 'ChunkLoadError'

    renderHook(() => useErrorBoundaryReporting(error))

    expect(mockCapture).toHaveBeenCalledWith(error, { chunk_load_error: true })
    expect(mockReload).toHaveBeenCalledTimes(1)
    // Melden vor dem Reload, sonst geht das Ereignis verloren
    expect(mockCapture.mock.invocationCallOrder[0]).toBeLessThan(mockReload.mock.invocationCallOrder[0])
  })

  it('meldet normale Fehler ohne Markierung und ohne Reload', () => {
    const error = new Error('Cannot read properties of undefined')

    renderHook(() => useErrorBoundaryReporting(error))

    expect(mockCapture).toHaveBeenCalledWith(error, undefined)
    expect(mockReload).not.toHaveBeenCalled()
  })

  it('verarbeitet denselben Fehler bei Re-Render nur einmal', () => {
    const error = new Error('Loading chunk 5 failed.')
    const { rerender } = renderHook(() => useErrorBoundaryReporting(error))

    rerender()

    expect(mockCapture).toHaveBeenCalledTimes(1)
    expect(mockReload).toHaveBeenCalledTimes(1)
  })
})
