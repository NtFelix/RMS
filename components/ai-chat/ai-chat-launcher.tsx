"use client"

import { useState } from "react"
import dynamic from "next/dynamic"
import posthog from "posthog-js"
import { useFeatureFlagEnabled } from "@posthog/react"
import { useTheme } from "next-themes"
import { useAIChatStore } from "@/hooks/use-ai-chat-store"
import { useHydrated } from "@/hooks/use-hydrated"

// The chat (framer-motion, realtime, conversation list, org lookup) loads on the first open. Until then only the
// floating button is shown; it is a chunk of its own as well, so framer-motion stays out of the layout chunk.
const loadAIChatSidebar = () => import("./ai-chat-sidebar").then((mod) => mod.AIChatSidebar)
const AIChatSidebar = dynamic(loadAIChatSidebar, { ssr: false })
// Hovering or focusing the button starts loading, so the panel is usually there by the time of the click
const preloadSidebar = () => {
  loadAIChatSidebar().catch(() => {})
}
const SidebarFloatingButton = dynamic(
  () => import("./ai-chat-floating-button").then((mod) => mod.SidebarFloatingButton),
  { ssr: false },
)

export function AIChatLauncher() {
  const isAIAgentEnabled = useFeatureFlagEnabled("mietevo-ai-agent")
  // isOpen is persisted (localStorage): read it only after hydration
  const hydrated = useHydrated()
  const isOpen = useAIChatStore((s) => s.isOpen)
  const toggleOpen = useAIChatStore((s) => s.toggleOpen)
  const { theme, resolvedTheme } = useTheme()
  const [loaded, setLoaded] = useState(false)

  if (hydrated && isOpen && !loaded) setLoaded(true)

  if (!isAIAgentEnabled || !hydrated) return null
  // The sidebar renders its own floating button; stays mounted after the first open (closing animation, messages)
  // On phones `data-ai-button` keeps the height of the button free below the page (dashboard-layout-classes.ts). Both
  // returns share the same root element: if the marker vanished while the chat loads or is open, the page would jump.
  if (loaded || isOpen) {
    return (
      <div data-ai-button="" className="contents">
        <AIChatSidebar />
      </div>
    )
  }

  const isDark = (theme === "system" ? resolvedTheme : theme) === "dark"
  return (
    <div data-ai-button="" className="contents" onPointerEnter={preloadSidebar} onFocus={preloadSidebar}>
      <SidebarFloatingButton
        isOpen={false}
        isDark={isDark}
        onToggle={() => {
          // Same event as the sidebar sends when it opens
          // The path is only needed for this event, so it is read on click instead of subscribing to route changes
          posthog.capture("ai_chat_opened", { current_page: window.location.pathname })
          toggleOpen()
        }}
      />
    </div>
  )
}
