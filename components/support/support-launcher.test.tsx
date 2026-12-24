import { act, fireEvent, render, screen } from "@testing-library/react"
import { UserSettings } from "@/components/common/user-settings"
import { useSupportStore } from "@/hooks/use-support-store"
import type { SidebarUserData } from "@/lib/server/user-data"
import { SupportLauncher } from "./support-launcher"

let mockSupportEnabled = true
let mockUser: { id: string } | null = { id: "user-1" }

jest.mock("next/dynamic", () => () => () => <div data-testid="support-panel" />)
jest.mock("next/navigation", () => ({ useRouter: () => ({ push: jest.fn() }), usePathname: () => "/dashboard" }))
jest.mock("posthog-js/react", () => ({
  useFeatureFlagEnabled: (flag: string) => flag === "support-button" && mockSupportEnabled,
}))
jest.mock("@/components/auth/auth-provider", () => ({ useAuth: () => ({ user: mockUser }) }))
jest.mock("@/hooks/use-apartment-usage", () => ({
  useApartmentUsage: () => ({ count: 0, limit: null, progressPercentage: 0, isLoading: false, error: null }),
}))
jest.mock("@/hooks/use-user-profile", () => ({
  useUserProfile: () => ({ userName: "Erika Beispiel", userEmail: "erika@example.com", userInitials: "EB", isLoading: false }),
}))
jest.mock("@/utils/supabase/client", () => ({ createClient: jest.fn() }))

const sidebarData = {} as SidebarUserData

beforeEach(() => {
  mockSupportEnabled = true
  mockUser = { id: "user-1" }
  useSupportStore.getState().reset()
})

describe("SupportLauncher", () => {
  it("lädt nur das Support-Fenster, ohne eigenen Knopf über dem Inhalt", () => {
    render(<SupportLauncher />)
    expect(screen.getByTestId("support-panel")).toBeInTheDocument()
    expect(screen.queryByRole("button")).not.toBeInTheDocument()
  })

  it("rendert nichts ohne Anmeldung oder ohne Feature-Flag", () => {
    mockUser = null
    const { container, rerender } = render(<SupportLauncher />)
    expect(container).toBeEmptyDOMElement()

    mockUser = { id: "user-1" }
    mockSupportEnabled = false
    rerender(<SupportLauncher />)
    expect(container).toBeEmptyDOMElement()
  })
})

describe("Support im Profil-Menü", () => {
  const openMenu = () => fireEvent.keyDown(screen.getByRole("button", { name: "User menu" }), { key: "Enter" })

  it("öffnet das Support-Fenster und zeigt die Zahl ungelesener Nachrichten", async () => {
    jest.useFakeTimers()
    try {
      useSupportStore.setState({ unreadCount: 3 })
      render(<UserSettings collapsed initialData={sidebarData} />)
      openMenu()

      const item = screen.getByRole("menuitem", { name: /Support/ })
      expect(item).toHaveTextContent("3 neu")
      expect(useSupportStore.getState().isOpen).toBe(false)
      fireEvent.click(item)
      act(() => {
        jest.runOnlyPendingTimers()
      })
      expect(useSupportStore.getState().isOpen).toBe(true)
    } finally {
      jest.useRealTimers()
    }
  })

  it("fehlt ohne Feature-Flag", () => {
    mockSupportEnabled = false
    render(<UserSettings collapsed initialData={sidebarData} />)
    openMenu()
    expect(screen.getByRole("menuitem", { name: /Einstellungen/ })).toBeInTheDocument()
    expect(screen.queryByRole("menuitem", { name: /Support/ })).not.toBeInTheDocument()
  })
})
