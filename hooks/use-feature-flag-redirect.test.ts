import { act, renderHook } from "@testing-library/react"
import { useFeatureFlagEnabled, usePostHog } from "posthog-js/react"
import { useFeatureFlagRedirect } from "./use-feature-flag-redirect"

const replace = jest.fn()
const router = { replace }
jest.mock("next/navigation", () => ({ useRouter: () => router }))
jest.mock("posthog-js/react", () => ({ useFeatureFlagEnabled: jest.fn(), usePostHog: jest.fn() }))

let flagsGeladen: () => void
const posthog = { onFeatureFlags: (callback: () => void) => { flagsGeladen = callback; return () => {} } }

beforeEach(() => {
  replace.mockClear()
  jest.mocked(usePostHog).mockReturnValue(posthog as unknown as ReturnType<typeof usePostHog>)
  jest.mocked(useFeatureFlagEnabled).mockReturnValue(undefined as unknown as boolean)
})

it("wartet, bis die Flags geladen sind, und leitet dann auch bei fehlendem Flag weiter", () => {
  const { result } = renderHook(() => useFeatureFlagRedirect("aus"))
  expect(result.current).toEqual({ isLoading: true, isAllowed: false })
  expect(replace).not.toHaveBeenCalled()

  act(() => flagsGeladen())
  expect(result.current).toEqual({ isLoading: false, isAllowed: false })
  expect(replace).toHaveBeenCalledWith("/")
})

it("leitet bei false weiter und zeigt die Seite bei true", () => {
  jest.mocked(useFeatureFlagEnabled).mockReturnValue(false)
  renderHook(() => useFeatureFlagRedirect("aus", "/preise"))
  expect(replace).toHaveBeenCalledWith("/preise")

  replace.mockClear()
  jest.mocked(useFeatureFlagEnabled).mockReturnValue(true)
  const { result } = renderHook(() => useFeatureFlagRedirect("an"))
  act(() => flagsGeladen())
  expect(result.current).toEqual({ isLoading: false, isAllowed: true })
  expect(replace).not.toHaveBeenCalled()
})
