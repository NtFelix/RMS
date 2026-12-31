"use client" // Make this a client component
import type React from "react"
import { AuthProvider } from "@/components/auth/auth-provider"
import { SidebarUserData } from "@/lib/server/user-data"
import { EmailVerificationNotifier } from '@/components/auth/email-verification-notifier'
import { Suspense } from "react"
import { useCommandMenu } from "@/hooks/use-command-menu"
import { LazyOnFirstOpen, usePreloadWhenIdle } from "@/components/common/lazy-on-first-open"
import { DashboardLayout } from "@/components/dashboard/dashboard-layout"
import dynamic from 'next/dynamic'
import { GlobalModals } from "./global-modals"
import { OnboardingGate } from "@/components/onboarding/onboarding-gate"
import { AIChatLauncher } from "@/components/ai-chat/ai-chat-launcher"
import { NestedDialogProvider } from "@/components/ui/nested-dialog"; // Added
// The search (cmdk, useSearch with its listeners and server actions) opens from the search entry of the rail; it
// loads on the first open and is preloaded when the browser is idle, so that first open does not wait either.
const loadCommandMenu = () => import('@/components/search/command-menu').then(mod => mod.CommandMenu)
const CommandMenu = dynamic(loadCommandMenu, { ssr: false })
const PRELOADED_SEARCH = [loadCommandMenu] as const

function LazyCommandMenu() {
  const open = useCommandMenu((s) => s.open)
  usePreloadWhenIdle(PRELOADED_SEARCH)
  return (
    <LazyOnFirstOpen open={open}>
      <CommandMenu />
    </LazyOnFirstOpen>
  )
}

export default function DashboardInnerLayout({
  children,
  sidebarData,
  hinweis,
}: Readonly<{
  children: React.ReactNode
  sidebarData: SidebarUserData
  hinweis?: React.ReactNode
}>) {
  return (
    <AuthProvider>
      <NestedDialogProvider>
        <Suspense fallback={null}>
          <EmailVerificationNotifier />
        </Suspense>
        <LazyCommandMenu />
        <DashboardLayout sidebarData={sidebarData} hinweis={hinweis}>{children}</DashboardLayout>
        {/* Render modals: They control their own open/close state via the store */}
        <GlobalModals />
      </NestedDialogProvider>
      <OnboardingGate allowedModules={sidebarData.modulePermissions} />
      <AIChatLauncher />
    </AuthProvider>
  )
}
