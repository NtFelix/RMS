"use client"

import { useEffect, useState } from "react"
import dynamic from "next/dynamic"
import { useOnboardingStore } from "@/hooks/use-onboarding-store"
import { useHydrated } from "@/hooks/use-hydrated"

// driver.js, its CSS and the setup wizard load only when needed: for a new user (wizard or tour not done yet) or
// when the tour is started from the settings. Users who finished onboarding never load them.
const loadOnboardingTour = () => import("./onboarding-tour").then((mod) => mod.OnboardingTour)
const OnboardingTour = dynamic(loadOnboardingTour, { ssr: false })

// Phones skip onboarding without marking it as completed; users see it when they return on desktop
const isMobileDevice = () => window.innerWidth < 768

/** Checks once per mount whether the setup wizard or the guided tour has to start, and loads the tour only then. */
export function OnboardingTourGate() {
  // The store is persisted (localStorage): read it only after hydration, the server renders nothing here
  const hydrated = useHydrated()
  const isActive = useOnboardingStore((s) => s.isActive)
  const [needsWizard, setNeedsWizard] = useState(false)
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    // Aborted on unmount (and between the two StrictMode runs in development): the aborted run never touches state
    // or the store, so only the last run of the effect can start the wizard or the tour.
    const controller = new AbortController()
    const { signal } = controller
    const checkOnboardingStatus = async () => {
      if (isMobileDevice()) return

      try {
        // First check if setup wizard needs to be shown
        const setupResponse = await fetch("/api/user/setup", { signal })
        if (!setupResponse.ok) {
          // Handle case where API call fails - prevent tour from starting
          console.error("Failed to fetch setup status:", setupResponse.statusText)
          return
        }
        const setupData = await setupResponse.json()
        if (signal.aborted) return
        if (!setupData.setupCompleted) {
          setNeedsWizard(true)
          return
        }

        // Then check onboarding (guided tour) status
        const response = await fetch("/api/user/onboarding", { signal })
        if (response.ok) {
          const data = await response.json()
          if (!signal.aborted && !data.completed && !useOnboardingStore.getState().isActive) {
            useOnboardingStore.getState().startTour()
          }
        }
      } catch (error) {
        if (signal.aborted) return
        console.error("Failed to check onboarding status:", error)
      }
    }

    checkOnboardingStatus()
    return () => controller.abort()
  }, [])

  const needed = hydrated && (needsWizard || isActive)
  if (needed && !loaded) setLoaded(true)
  // Stays mounted once loaded: the tour destroys driver.js and closes its dialogs itself
  if (!needed && !loaded) return null
  return <OnboardingTour initialShowSetupWizard={needsWizard} />
}
