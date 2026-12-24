"use client"

import dynamic from "next/dynamic"
import { useFeatureFlagEnabled } from "posthog-js/react"
import { POSTHOG_FEATURE_FLAGS } from "@/lib/constants"
import { useAuth } from "@/components/auth/auth-provider"

const SupportPanel = dynamic(
  () => import("@/components/support/support-panel").then((mod) => mod.SupportPanel),
  { ssr: false },
)

/** Lädt das Support-Fenster. Geöffnet wird es auf allen Bildschirmgrößen über das Profil-Menü (UserSettings). */
export function SupportLauncher() {
  const { user } = useAuth()
  const supportEnabled = useFeatureFlagEnabled(POSTHOG_FEATURE_FLAGS.SUPPORT_BUTTON)

  if (!user || !supportEnabled) {
    return null
  }

  return <SupportPanel />
}

