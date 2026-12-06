import React from "react"
import { act, render, screen } from "@testing-library/react"
import { AuthProvider, useAuth } from "./auth-provider"

const mockRefresh = jest.fn()
const mockGetUser = jest.fn()
let mockAuthCallback: ((event: string, session: unknown) => void) | undefined
const mockUnsubscribe = jest.fn()

jest.mock("next/navigation", () => {
  // Stabile Router-Instanz wie im echten Next (sonst würde der Effekt bei jedem Render neu abonnieren)
  const router = { refresh: (...args: unknown[]) => mockRefresh(...args) }
  return { useRouter: () => router }
})
jest.mock("@/utils/supabase/client", () => {
  // Stabile Client-Instanz wie beim echten Singleton
  const client = {
    auth: {
      getUser: (...args: unknown[]) => mockGetUser(...args),
      onAuthStateChange: (cb: (event: string, session: unknown) => void) => {
        mockAuthCallback = cb
        return { data: { subscription: { unsubscribe: mockUnsubscribe } } }
      },
    },
  }
  return { createClient: () => client }
})
jest.mock("posthog-js", () => ({ __esModule: true, default: {} }))
jest.mock("@/lib/posthog-support", () => ({ resetSupportIdentity: jest.fn() }))
jest.mock("@/hooks/use-support-store", () => ({
  useSupportStore: { getState: () => ({ reset: jest.fn() }) },
}))

function Probe() {
  const { user } = useAuth()
  return <p data-testid="user">{user?.id ?? "none"}</p>
}

const sessionOf = (id: string) => ({ user: { id } })

async function renderProvider(initialUserId: string | null) {
  mockGetUser.mockResolvedValue({ data: { user: initialUserId ? { id: initialUserId } : null } })
  render(
    <AuthProvider>
      <Probe />
    </AuthProvider>,
  )
  await act(async () => {})
}

describe("AuthProvider: router.refresh() bei SIGNED_IN", () => {
  beforeEach(() => {
    mockRefresh.mockClear()
    mockAuthCallback = undefined
  })

  it("lädt bei SIGNED_IN desselben Nutzers (Tab-Rückkehr, Events anderer Tabs) nicht neu", async () => {
    await renderProvider("user-1")

    act(() => mockAuthCallback!("SIGNED_IN", sessionOf("user-1")))
    act(() => mockAuthCallback!("SIGNED_IN", sessionOf("user-1")))

    expect(mockRefresh).not.toHaveBeenCalled()
    expect(screen.getByTestId("user")).toHaveTextContent("user-1")
  })

  it("lädt neu, wenn aus 'nicht angemeldet' ein Login wird, aber nur einmal", async () => {
    await renderProvider(null)

    act(() => mockAuthCallback!("SIGNED_IN", sessionOf("user-1")))
    act(() => mockAuthCallback!("SIGNED_IN", sessionOf("user-1")))

    expect(mockRefresh).toHaveBeenCalledTimes(1)
    expect(screen.getByTestId("user")).toHaveTextContent("user-1")
  })

  it("lädt neu, wenn ein anderer Nutzer angemeldet wird", async () => {
    await renderProvider("user-1")

    act(() => mockAuthCallback!("SIGNED_IN", sessionOf("user-2")))

    expect(mockRefresh).toHaveBeenCalledTimes(1)
    expect(screen.getByTestId("user")).toHaveTextContent("user-2")
  })

  it("lädt bei SIGNED_OUT neu und danach bei erneutem Login wieder", async () => {
    await renderProvider("user-1")

    act(() => mockAuthCallback!("SIGNED_OUT", null))
    expect(mockRefresh).toHaveBeenCalledTimes(1)
    expect(screen.getByTestId("user")).toHaveTextContent("none")

    act(() => mockAuthCallback!("SIGNED_IN", sessionOf("user-1")))
    expect(mockRefresh).toHaveBeenCalledTimes(2)
  })

  describe("getUser() antwortet erst nach einem Auth-Event", () => {
    function renderWithPendingGetUser() {
      let resolveGetUser!: (id: string | null) => void
      mockGetUser.mockReturnValue(
        new Promise((resolve) => {
          resolveGetUser = (id) => resolve({ data: { user: id ? { id } : null } })
        }),
      )
      render(
        <AuthProvider>
          <Probe />
        </AuthProvider>,
      )
      return resolveGetUser
    }

    it("Hard-Load: initiales SIGNED_IN vor getUser lädt einmal neu, die spätere Antwort ändert nichts", async () => {
      const resolveGetUser = renderWithPendingGetUser()

      act(() => mockAuthCallback!("SIGNED_IN", sessionOf("user-1")))
      await act(async () => resolveGetUser("user-1"))
      act(() => mockAuthCallback!("SIGNED_IN", sessionOf("user-1")))

      expect(mockRefresh).toHaveBeenCalledTimes(1)
      expect(screen.getByTestId("user")).toHaveTextContent("user-1")
    })

    it("eine verspätete getUser-Antwort setzt nach Abmelden nicht wieder den alten Nutzer", async () => {
      const resolveGetUser = renderWithPendingGetUser()

      act(() => mockAuthCallback!("SIGNED_OUT", null))
      await act(async () => resolveGetUser("user-1"))

      expect(screen.getByTestId("user")).toHaveTextContent("none")
      // Erneuter Login desselben Nutzers muss neu laden (Ref darf nicht auf dem alten Nutzer stehen)
      act(() => mockAuthCallback!("SIGNED_IN", sessionOf("user-1")))
      expect(mockRefresh).toHaveBeenCalledTimes(2)
    })

    it("eine verspätete getUser-Antwort überschreibt einen Nutzerwechsel nicht", async () => {
      const resolveGetUser = renderWithPendingGetUser()

      act(() => mockAuthCallback!("SIGNED_IN", sessionOf("user-2")))
      await act(async () => resolveGetUser("user-1"))

      expect(screen.getByTestId("user")).toHaveTextContent("user-2")
    })
  })
})
