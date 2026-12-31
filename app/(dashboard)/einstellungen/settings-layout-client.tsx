"use client"

import { useMemo } from "react"
import { SettingsSidebar } from "@/components/settings/sidebar"
import { SETTINGS_CONTENT_CLASS, SETTINGS_LAYOUT_CLASS } from "@/components/settings/settings-layout-classes"
import type { Tab } from "@/types/settings"
import {
  User as UserIcon,
  Lock,
  CreditCard,
  DownloadCloud,
  Info,
  Monitor,
  FlaskConical,
  Mail,
  Brain,
  Key,
  Bot,
} from "lucide-react"
import { useFeatureFlagEnabled } from "posthog-js/react"
import { POSTHOG_FEATURE_FLAGS } from "@/lib/constants"

interface SettingsLayoutClientProps {
  children: React.ReactNode
  apiZugriffAktiviert?: boolean
  canManageOrg?: boolean
  /** Data export is owner/admin only (enforced by POST /api/export; the tab is only a convenience) */
  canExportData?: boolean
  /** Modul billing:ansehen; die Abo-Seite prüft selbst */
  canViewAbo?: boolean
}

export function SettingsLayoutClient({
  children,
  apiZugriffAktiviert = false,
  canManageOrg = false,
  canExportData = false,
  canViewAbo = false,
}: SettingsLayoutClientProps) {
  const mailsEnabled = useFeatureFlagEnabled(POSTHOG_FEATURE_FLAGS.MAILS_TAB)
  const aiAgentEnabled = useFeatureFlagEnabled(POSTHOG_FEATURE_FLAGS.MIETEVO_AI_AGENT)

  const tabs = useMemo<Omit<Tab, "content">[]>(
    () => [
      { value: "profil", label: "Profil", icon: UserIcon, group: "Konto" },
      { value: "sicherheit", label: "Sicherheit", icon: Lock, group: "Konto" },
      ...(canViewAbo ? [{ value: "abo", label: "Abo", icon: CreditCard, group: "Konto" }] : []),
      ...(mailsEnabled ? [{ value: "mail", label: "E-Mail", icon: Mail, group: "Konto" }] : []),
      { value: "darstellung", label: "Darstellung", icon: Monitor, group: "Konto" },
      ...(canExportData ? [{ value: "datenexport", label: "Datenexport", icon: DownloadCloud, group: "Konto" }] : []),
      { value: "vorschau", label: "Vorschau", icon: FlaskConical, group: "Konto" },
      ...(aiAgentEnabled ? [{ value: "ki", label: "KI", icon: Brain, group: "Konto" }] : []),
      { value: "mietevo", label: "Mietevo", icon: Info, group: "Konto" },
      // Flag-gated only: members need this tab to submit key requests; approval is
      // permission-checked server-side, not by hiding the tab.
      ...(apiZugriffAktiviert ? [{ value: "api-keys", label: "API-Keys", icon: Key, group: "Organisation" }] : []),
      ...(canManageOrg ? [{ value: "mcp", label: "MCP-Server", icon: Bot, group: "Organisation" }] : []),
    ],
    [mailsEnabled, aiAgentEnabled, apiZugriffAktiviert, canManageOrg, canExportData, canViewAbo],
  )

  return (
    <div className={SETTINGS_LAYOUT_CLASS}>
      <SettingsSidebar tabs={tabs} />
      <div className={SETTINGS_CONTENT_CLASS}>
        {children}
      </div>
    </div>
  )
}
