import type React from "react"
import {
  BarChart3, Building2, Users, Wallet, FileSpreadsheet, CheckSquare,
  Folder, Mail, Search, Network, Bot, Contact,
} from "lucide-react"
import { ROUTES } from "@/lib/constants"

// Navigation of the dashboard sidebar. Kept free of client code so that DashboardLayoutSkeleton (prerendered)
// can show the same entries, with the same icons and labels, as the loaded sidebar.

export type SidebarNavItemType = {
  title: string;
  /** Short label under the icon in the narrow rail (when the title is too long for it); the title stays the tooltip. */
  railLabel?: string;
  href: string;
  icon: React.ElementType;
  /** Further routes that belong to this entry (it stays active there), e.g. /wohnungen for the houses entry. */
  activePaths?: string[];
  /** Target when the user lacks the module of `href` but has the one of this route (see useVisibleNavGroups). */
  fallbackHref?: string;
};

export type SidebarNavGroupType = {
  label: string;
  items: SidebarNavItemType[];
};

export const sidebarNavGroups: SidebarNavGroupType[] = [
  {
    label: "Allgemein",
    items: [
      {
        title: "Dashboard",
        href: ROUTES.HOME,
        icon: BarChart3,
      },
      {
        title: "Suche",
        href: ROUTES.SEARCH,
        icon: Search,
      },
      {
        title: "Organisationen",
        railLabel: "Organisation",
        href: "/organisation",
        icon: Network,
      },
    ]
  },
  {
    label: "Verwaltung",
    items: [
      {
        // Häuser und Wohnungen sind eine Seite (Ansichten in der Rail, Wohnungen im geöffneten Haus)
        title: "Objekte",
        href: "/objekte",
        icon: Building2,
        // /objekte auch hier: ohne Recht auf Häuser führt der Eintrag nach fallbackHref
        activePaths: ["/objekte", "/haeuser", "/wohnungen"],
        fallbackHref: "/wohnungen",
      },
      {
        title: "Mieter",
        href: "/mieter",
        icon: Users,
      },
      {
        title: "Kontakte",
        href: "/kontakte",
        icon: Contact,
      },
    ]
  },
  {
    label: "Finanzen",
    items: [
      {
        title: "Finanzen",
        href: "/finanzen",
        icon: Wallet,
      },
      {
        title: "Betriebskosten",
        railLabel: "Abrechnung",
        href: "/betriebskosten",
        icon: FileSpreadsheet,
      },
    ]
  },
  {
    label: "Tools",
    items: [
      {
        title: "Aufgaben",
        href: "/todos",
        icon: CheckSquare,
      },
      {
        title: "Dokumente",
        href: "/dateien",
        icon: Folder,
      },
      {
        title: "E-Mails",
        href: "/mails",
        icon: Mail,
      },
      {
        title: "KI-Agenten",
        railLabel: "Agenten",
        href: "/agenten",
        icon: Bot,
      },
    ]
  }
];

export const SIDEBAR_MODULE_MAP: Record<string, string> = {
  // Die Karte; ohne Recht auf Häuser führt der Eintrag zu den Wohnungen (fallbackHref)
  '/objekte': 'haeuser',
  '/wohnungen': 'wohnungen',
  '/mieter': 'mieter',
  '/kontakte': 'kontakte',
  '/finanzen': 'finanzen',
  '/betriebskosten': 'betriebskosten',
  '/todos': 'aufgaben',
  '/dateien': 'dokumente',
  '/organisation': 'organisation',
  '/agenten': 'agenten',
};

// Entries that only appear once their PostHog feature flag has loaded. The skeleton leaves them out, so they
// show up afterwards without moving the rest of the sidebar's chrome.
export const FEATURE_FLAGGED_NAV_HREFS: ReadonlySet<string> = new Set(['/dateien', '/mails', '/agenten', '/kontakte'])
