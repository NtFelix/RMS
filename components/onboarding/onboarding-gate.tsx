"use client"

import { useEffect, useState } from "react"
import dynamic from "next/dynamic"
import { useOnboardingStore } from "@/hooks/use-onboarding-store"
import { FloatingTour } from "./status-container"
import { useTourStation } from "./use-tour-station"

// The quick start loads only when it opens: users who are done with it never load it
const QuickStart = dynamic(() => import("./quick-start").then((mod) => mod.QuickStart), { ssr: false })

// On phones nothing starts by itself; users see the quick start when they return on a larger screen
const isPhone = () => window.innerWidth < 768

interface OnboardingGateProps {
  /** Modules the user can see, `null` without restrictions (see SidebarUserData). */
  allowedModules: ReadonlySet<string> | null
}

/** Loads the onboarding status once per mount, opens the quick start for new users and runs the short tour. */
export function OnboardingGate({ allowedModules }: OnboardingGateProps) {
  const isQuickStartOpen = useOnboardingStore((s) => s.isQuickStartOpen)
  const [loaded, setLoaded] = useState(false)
  useTourStation()

  useEffect(() => {
    useOnboardingStore.getState().configure({ allowedModules })
  }, [allowedModules])

  useEffect(() => {
    if (isPhone()) return
    // Aborted on unmount (and between the two StrictMode runs in development): only the last run can open something
    const controller = new AbortController()
    void useOnboardingStore
      .getState()
      .load({ signal: controller.signal })
      .then((status) => {
        if (status && !status.setup.setupCompleted) useOnboardingStore.getState().openQuickStart()
      })
    return () => controller.abort()
  }, [])

  // Stays mounted once loaded: it keeps inputs that are not saved yet
  if (isQuickStartOpen && !loaded) setLoaded(true)
  return (
    <>
      {loaded && <QuickStart />}
      <FloatingTour />
    </>
  )
}
