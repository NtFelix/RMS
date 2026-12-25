import { act, fireEvent, render, screen } from "@testing-library/react"
import posthog from "posthog-js"
import { useFeatureFlagEnabled } from "@posthog/react"
import { useAIChatStore } from "@/hooks/use-ai-chat-store"
import { AIChatLauncher } from "./ai-chat-launcher"

jest.mock("posthog-js", () => ({ __esModule: true, default: { capture: jest.fn() } }))
jest.mock("@posthog/react", () => ({ useFeatureFlagEnabled: jest.fn() }))
jest.mock("next-themes", () => ({ useTheme: () => ({ theme: "light", resolvedTheme: "light" }) }))

// The sidebar and the floating button are loaded via next/dynamic: markers named after their module
jest.mock("next/dynamic", () => (loader: () => unknown) => {
  const name = String(loader).match(/ai-chat-[\w-]+/)?.[0] ?? "unknown"
  const DynamicMarker = ({ onToggle }: { onToggle?: () => void }) => (
    <button type="button" data-testid={`dyn:${name}`} onClick={onToggle} />
  )
  return DynamicMarker
})
const mockLoadSidebar = jest.fn()
jest.mock("./ai-chat-sidebar", () => {
  mockLoadSidebar()
  return { AIChatSidebar: () => null }
})

const flag = useFeatureFlagEnabled as jest.Mock

beforeEach(() => {
  flag.mockReturnValue(true)
  useAIChatStore.setState({ isOpen: false })
  // The launcher reads the path from the location when the button is clicked
  window.history.pushState({}, "", "/haeuser")
  ;(posthog.capture as jest.Mock).mockClear()
})

describe("AIChatLauncher", () => {
  it("rendert ohne Feature-Flag nichts und lädt den Chat nicht", () => {
    flag.mockReturnValue(false)
    useAIChatStore.setState({ isOpen: true })
    const { container } = render(<AIChatLauncher />)
    expect(container).toBeEmptyDOMElement()
  })

  it("zeigt bis zum ersten Öffnen nur den schwebenden Knopf", () => {
    render(<AIChatLauncher />)
    expect(screen.getByTestId("dyn:ai-chat-floating-button")).toBeInTheDocument()
    expect(screen.queryByTestId("dyn:ai-chat-sidebar")).toBeNull()
  })

  it("öffnet per Knopf, meldet das wie die Sidebar und hängt die Sidebar dauerhaft ein", () => {
    render(<AIChatLauncher />)
    act(() => fireEvent.click(screen.getByTestId("dyn:ai-chat-floating-button")))

    expect(useAIChatStore.getState().isOpen).toBe(true)
    expect(posthog.capture).toHaveBeenCalledWith("ai_chat_opened", { current_page: "/haeuser" })
    expect(screen.getByTestId("dyn:ai-chat-sidebar")).toBeInTheDocument()

    // Closing keeps the sidebar (and its floating button, messages) mounted
    act(() => useAIChatStore.setState({ isOpen: false }))
    expect(screen.getByTestId("dyn:ai-chat-sidebar")).toBeInTheDocument()
    expect(screen.queryByTestId("dyn:ai-chat-floating-button")).toBeNull()
  })

  it("hält den Platz des Knopfs auf dem Handy durchgehend frei, sonst springt die Seite beim Öffnen", () => {
    const { container } = render(<AIChatLauncher />)
    const marker = container.querySelector("[data-ai-button]")
    expect(marker).toBeInTheDocument()
    act(() => useAIChatStore.setState({ isOpen: true }))
    expect(container.querySelector("[data-ai-button]")).toBe(marker)
    act(() => useAIChatStore.setState({ isOpen: false }))
    expect(container.querySelector("[data-ai-button]")).toBe(marker)
  })

  it("hängt die Sidebar sofort ein, wenn der Chat aus der letzten Sitzung offen ist", () => {
    useAIChatStore.setState({ isOpen: true })
    render(<AIChatLauncher />)
    expect(screen.getByTestId("dyn:ai-chat-sidebar")).toBeInTheDocument()
  })

  it("lädt die Sidebar vor, sobald der Zeiger über dem Knopf ist", () => {
    render(<AIChatLauncher />)
    fireEvent.pointerEnter(screen.getByTestId("dyn:ai-chat-floating-button").parentElement as HTMLElement)
    return Promise.resolve().then(() => expect(mockLoadSidebar).toHaveBeenCalled())
  })
})
