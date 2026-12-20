import { act, render, screen } from "@testing-library/react"
import { useCommandMenu } from "@/hooks/use-command-menu"
import DashboardInnerLayout from "./layout-inner"
import type { SidebarUserData } from "@/lib/server/user-data"

// Each part loaded via next/dynamic becomes a marker named after its module (see global-modals.test.tsx)
jest.mock("next/dynamic", () => (loader: () => unknown) => {
  const name = String(loader).match(/components\/[\w/-]+/)?.[0] ?? "unknown"
  const DynamicMarker = () => <div data-testid={`dyn:${name}`} />
  DynamicMarker.displayName = `Dynamic(${name})`
  return DynamicMarker
})

jest.mock("@/components/auth/auth-provider", () => ({
  AuthProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}))
jest.mock("@/components/auth/email-verification-notifier", () => ({ EmailVerificationNotifier: () => null }))
jest.mock("@/components/dashboard/dashboard-layout", () => ({
  DashboardLayout: ({ children }: { children: React.ReactNode }) => <main>{children}</main>,
}))
jest.mock("./global-modals", () => ({ GlobalModals: () => null }))
jest.mock("@/components/ai-chat/ai-chat-launcher", () => ({ AIChatLauncher: () => <div data-testid="ai-chat-launcher" /> }))
jest.mock("@/components/onboarding/onboarding-tour-gate", () => ({ OnboardingTourGate: () => <div data-testid="onboarding-gate" /> }))
// Preloaded when idle: a stand-in, so the timer flush after each test does not load the real search
jest.mock("@/components/search/command-menu", () => ({ CommandMenu: () => null }))

const SIDEBAR_DATA = { user: { id: "user-1" } } as unknown as SidebarUserData

beforeEach(() => {
  useCommandMenu.setState({ open: false })
})

describe("DashboardInnerLayout", () => {
  it("rendert die Seite", () => {
    render(
      <DashboardInnerLayout sidebarData={SIDEBAR_DATA}>
        <p>Seite</p>
      </DashboardInnerLayout>,
    )
    expect(screen.getByText("Seite")).toBeInTheDocument()
    // The tour itself loads only when the gate needs it (see onboarding-tour-gate.test.tsx)
    expect(screen.getByTestId("onboarding-gate")).toBeInTheDocument()
    expect(screen.queryByTestId("dyn:components/onboarding/onboarding-tour")).toBeNull()
    // Likewise the chat: only the launcher is part of the layout (see ai-chat-launcher.test.tsx)
    expect(screen.getByTestId("ai-chat-launcher")).toBeInTheDocument()
  })

  it("lädt die Suche erst beim ersten Öffnen und lässt sie danach eingehängt", () => {
    render(<DashboardInnerLayout sidebarData={SIDEBAR_DATA}>{null}</DashboardInnerLayout>)
    expect(screen.queryByTestId("dyn:components/search/command-menu")).toBeNull()

    act(() => useCommandMenu.getState().setOpen(true))
    const menu = screen.getByTestId("dyn:components/search/command-menu")

    act(() => useCommandMenu.getState().setOpen(false))
    expect(screen.getByTestId("dyn:components/search/command-menu")).toBe(menu)
  })
})
