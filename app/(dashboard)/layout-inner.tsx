"use client" // Make this a client component
import type React from "react"
import { AuthProvider } from "@/components/auth/auth-provider"
import { SidebarUserData } from "@/lib/server/user-data"
import { EmailVerificationNotifier } from '@/components/auth/email-verification-notifier'
import { Suspense } from "react"
import { CommandMenu } from "@/components/search/command-menu"
import { DashboardLayout } from "@/components/dashboard/dashboard-layout"
import dynamic from 'next/dynamic'
import { GlobalModals } from "./global-modals"
import { NestedDialogProvider } from "@/components/ui/nested-dialog"; // Added
const OnboardingTour = dynamic(() => import('@/components/onboarding/onboarding-tour').then(mod => mod.OnboardingTour), { ssr: false })
const AIChatSidebar = dynamic(() => import('@/components/ai-chat/ai-chat-sidebar').then(mod => mod.AIChatSidebar), { ssr: false })


export default function DashboardInnerLayout({
  children,
  sidebarData,
}: Readonly<{
  children: React.ReactNode
  sidebarData: SidebarUserData
}>) {
  return (
    <AuthProvider>
      <NestedDialogProvider>
        <Suspense fallback={null}>
          <EmailVerificationNotifier />
        </Suspense>
        <CommandMenu />
        <DashboardLayout sidebarData={sidebarData}>{children}</DashboardLayout>
        {/* Render modals: They control their own open/close state via the store */}
        <GlobalModals />
      </NestedDialogProvider>
      <OnboardingTour />
      <AIChatSidebar />
    </AuthProvider>
  )
}
