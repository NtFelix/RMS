import { act, renderHook } from '@testing-library/react'
import {
  useActiveStateStore,
  useActiveStateSync,
  useBreadcrumbActiveState,
  useDirectoryActiveState,
} from '@/hooks/use-active-state-manager'

jest.mock('next/navigation', () => ({
  usePathname: jest.fn(() => '/dateien'),
}))

// The hooks select single values from the store: they re-render for their own values only, not for every write.
describe('active state hooks with single selectors', () => {
  beforeEach(() => {
    useActiveStateStore.getState().reset()
  })

  it('useDirectoryActiveState follows the active directory (isDirectoryActive reads it)', () => {
    const { result } = renderHook(() => useDirectoryActiveState())
    expect(result.current.isDirectoryActive('/a')).toBe(false)

    act(() => result.current.updateActiveDirectory('/a'))

    expect(result.current.activeDirectoryPath).toBe('/a')
    expect(result.current.currentDirectory).toBe('/a')
    expect(result.current.isDirectoryActive('/a')).toBe(true)
    expect(result.current.getDirectoryActiveClasses('/a')).toContain('font-medium')
  })

  it('useBreadcrumbActiveState does not re-render for a route change', () => {
    let renders = 0
    renderHook(() => {
      renders += 1
      return useBreadcrumbActiveState()
    })
    const before = renders

    act(() => useActiveStateStore.getState().updateActiveRoute('/haeuser'))
    expect(renders).toBe(before)

    act(() => useActiveStateStore.getState().updateBreadcrumbs([{ name: 'Ordner', path: '/ordner' }] as never))
    expect(renders).toBeGreaterThan(before)
  })

  it('useActiveStateSync keeps stable callbacks and exposes the state', () => {
    const { result, rerender } = renderHook(() => useActiveStateSync())
    const { syncActiveState, updateActiveDirectory, updateBreadcrumbs } = result.current

    act(() => result.current.syncActiveState('/b', []))
    rerender()

    expect(result.current.activeState.activeDirectoryPath).toBe('/b')
    expect(result.current.syncActiveState).toBe(syncActiveState)
    expect(result.current.updateActiveDirectory).toBe(updateActiveDirectory)
    expect(result.current.updateBreadcrumbs).toBe(updateBreadcrumbs)
  })
})
