"use client"

import type { ReactNode } from "react"
import { useFeatureFlagRedirect } from "@/hooks/use-feature-flag-redirect"

/** Zeigt eine öffentliche Seite nur mit eingeschaltetem Feature-Flag, sonst geht es zur Startseite */
export function SeiteMitFlag({ flag, children }: { flag: string; children: ReactNode }) {
  const { isAllowed } = useFeatureFlagRedirect(flag)
  return isAllowed ? children : null
}
