"use client"

import { useState } from "react"
import { motion, AnimatePresence } from "framer-motion"
import { ChevronDown, Mail } from "lucide-react"
import Image from "next/image"
import Link from "next/link"
import { useFeatureFlagEnabled } from "posthog-js/react"
import { BRAND_NAME, SUPPORT_EMAIL, ROUTES, EXTERNAL_LINKS, LOGO_URL, POSTHOG_FEATURE_FLAGS } from "@/lib/constants"
import { trackFooterLinkClicked, trackFooterSocialClicked, type FooterCategory } from "@/lib/posthog-landing-events"
import type { FooterLink } from "@/lib/types"
import { cn } from "@/lib/utils"
import { FooterSterne, FooterSzene } from "./footer-szene"
import szeneStyles from "./footer-szene/footer-szene.module.css"

// Pixel-perfect official X (formerly Twitter) SVG logo icon
const XIcon = (props: React.SVGProps<SVGSVGElement>) => (
  <svg viewBox="0 0 24 24" fill="currentColor" {...props}>
    <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/>
  </svg>
)

// Special links that require custom routing or display text
const specialLinks: Record<string, FooterLink> = {
  "Wohnungsverwaltung": { href: ROUTES.FEATURES_WOHNUNGSVERWALTUNG, text: "Wohnungsverwaltung" },
  "Finanzverwaltung": { href: ROUTES.FEATURES_FINANZVERWALTUNG, text: "Finanzverwaltung" },
  "Betriebskosten": { href: ROUTES.FEATURES_BETRIEBSKOSTEN, text: "Betriebskosten" },
  "MCP-Server": { href: ROUTES.FEATURES_MCP_SERVER, text: "MCP-Server" },
  "API": { href: ROUTES.FEATURES_API, text: "API" },
  "Hilfezentrum": { href: EXTERNAL_LINKS.DOCUMENTATION, text: "Dokumentation", target: "_blank", rel: "noopener noreferrer" },
  "Datenschutz": { href: ROUTES.PRIVACY, text: "Datenschutz" },
  "AGB": { href: ROUTES.TERMS, text: "AGB" },
  "Impressum": { href: ROUTES.IMPRESSUM, text: "Impressum" },
  "Preise": { href: ROUTES.PRICING, text: "Preise" },
  "Kontakt": { href: `mailto:${SUPPORT_EMAIL}`, text: "Kontakt" },
  "Privatvermieter": { href: "/loesungen/privatvermieter", text: "Privatvermieter" },
  "kleine Hausverwaltungen": { href: "/loesungen/kleine-mittlere-hausverwaltungen", text: "kleine Hausverwaltungen" },
  "Hausverwaltungen": { href: "/loesungen/grosse-hausverwaltungen", text: "Hausverwaltungen" },
}

const socialLinks = [
  { icon: XIcon, href: "https://x.com/Mietevo", label: "X (formerly Twitter)", platform: "twitter" as const },
  { icon: Mail, href: `mailto:${SUPPORT_EMAIL}`, label: "Email", platform: "email" as const },
]

// Map category names to FooterCategory type
const categoryMap: Record<string, FooterCategory> = {
  "Funktionen": "funktionen",
  "Ressourcen": "ressourcen",
  "Mietevo für": "loesungen",
}

export default function Footer() {
  const showLoesungen = useFeatureFlagEnabled('show-loesungen-dropdown')
  const showMcpServer = useFeatureFlagEnabled(POSTHOG_FEATURE_FLAGS.SHOW_MCP_SERVER)
  const showApi = useFeatureFlagEnabled(POSTHOG_FEATURE_FLAGS.SHOW_API)

  // Dynamic link categories depending on the feature flag
  const activeFooterLinks = {
    Funktionen: [
      "Wohnungsverwaltung",
      "Finanzverwaltung",
      "Betriebskosten",
      ...(showMcpServer ? ["MCP-Server"] : []),
      ...(showApi ? ["API"] : []),
    ],
    Ressourcen: [
      "Preise",
      "Hilfezentrum",
      "Kontakt",
    ],
    ...(showLoesungen ? {
      "Mietevo für": [
        "Privatvermieter",
        "kleine Hausverwaltungen",
        "Hausverwaltungen",
      ]
    } : {})
  }

  // Mobile Accordion state
  const [openMobileCategory, setOpenMobileCategory] = useState<string | null>(null)
  const toggleCategory = (category: string) => {
    setOpenMobileCategory(prev => prev === category ? null : category)
  }

  return (
    <footer
      id="footer"
      className={cn("relative overflow-hidden rounded-t-[2rem] md:rounded-t-[2.5rem] text-foreground", szeneStyles.nacht)}
    >
      <div className="relative">
        <div className="max-w-6xl mx-auto relative z-10 px-6 md:px-8 pt-14 md:pt-20">
          {/* Dynamic grid classes based on showLoesungen feature flag */}
          <div className={`grid grid-cols-1 md:grid-cols-2 ${showLoesungen ? "lg:grid-cols-5" : "lg:grid-cols-4"} gap-x-12 gap-y-6 md:gap-y-12`}>
            {/* Brand Section (spans 2 columns on desktop) */}
            <div className="lg:col-span-2 space-y-6">
              <div className="flex items-center gap-3">
                <Image
                  src={LOGO_URL}
                  alt={`${BRAND_NAME} Mascot`}
                  width={32}
                  height={32}
                  className="w-8 h-8 object-contain select-none"
                />
                <h3 className="text-xl font-bold text-foreground tracking-tight">
                  {BRAND_NAME}
                </h3>
              </div>
              
              <p className="text-muted-foreground leading-relaxed text-sm max-w-sm">
                Mit Mietevo verwalten Sie Ihre Mietobjekte professionell. Automatische Betriebskostenabrechnungen, Mieterverwaltung und Finanzen. Alles in einer Software.
              </p>

              {/* Minimal inline grey-to-dark social icons matching Graphy design */}
              <div className="flex gap-4 pt-1">
                {socialLinks.map((social) => (
                  <motion.a
                    key={social.platform}
                    href={social.href}
                    target={social.href.startsWith("http") ? "_blank" : undefined}
                    rel={social.href.startsWith("http") ? "noopener noreferrer" : undefined}
                    whileHover={{ scale: 1.1 }}
                    whileTap={{ scale: 0.95 }}
                    className="text-muted-foreground hover:text-foreground transition-colors duration-200"
                    aria-label={social.label}
                    onClick={() => trackFooterSocialClicked(social.platform, social.href)}
                  >
                    <social.icon className="w-5 h-5" />
                  </motion.a>
                ))}
              </div>
            </div>

            {/* Links Sections (spans remaining 2 or 3 columns on desktop dynamically) */}
            {Object.entries(activeFooterLinks)
              .filter(([, links]) => links.length > 0)
              .map(([category, links]) => {
                const isAccordionOpen = openMobileCategory === category
                const footerCategory = categoryMap[category]
                const linkItems = links.map((link) => {
                  const specialLink = specialLinks[link]
                  return (
                    <li key={link}>
                      {specialLink ? (
                        <Link
                          href={specialLink.href}
                          target={specialLink.target}
                          rel={specialLink.rel}
                          className="text-muted-foreground hover:text-foreground transition-colors text-sm hover:underline"
                          onClick={() => trackFooterLinkClicked(specialLink.text, footerCategory, specialLink.href)}
                        >
                          {specialLink.text}
                        </Link>
                      ) : (
                        <button
                          type="button"
                          className="text-muted-foreground hover:text-foreground transition-colors text-sm text-left hover:underline"
                          onClick={() => trackFooterLinkClicked(link, footerCategory, "#")}
                        >
                          {link}
                        </button>
                      )}
                    </li>
                  )
                })
                return (
                  <div key={category} className="border-b border-border/40 md:border-b-0 pb-4 md:pb-0">
                    <button
                      type="button"
                      onClick={() => toggleCategory(category)}
                      className="w-full md:cursor-default flex items-center justify-between text-left text-foreground font-semibold mb-2 md:mb-4 focus:outline-none"
                    >
                      <span className="text-sm font-semibold tracking-wide text-foreground select-none">{category}</span>
                      <ChevronDown 
                        className={`w-4 h-4 text-muted-foreground md:hidden transition-transform duration-300 ${isAccordionOpen ? "rotate-180 text-primary" : ""}`} 
                      />
                    </button>
                    
                    {/* Mobile collapsible view */}
                    <div className="md:hidden">
                      <AnimatePresence initial={false}>
                        {isAccordionOpen && (
                          <motion.ul 
                            initial="collapsed"
                            animate="open"
                            exit="collapsed"
                            variants={{
                              open: { opacity: 1, height: "auto", marginTop: 12 },
                              collapsed: { opacity: 0, height: 0, marginTop: 0 }
                            }}
                            transition={{ duration: 0.3, ease: [0.04, 0.62, 0.23, 0.98] }}
                            className="space-y-3 overflow-hidden"
                          >
                            {linkItems}
                          </motion.ul>
                        )}
                      </AnimatePresence>
                    </div>

                    {/* Desktop always visible view */}
                    <ul className="hidden md:block space-y-3 mt-4">
                      {linkItems}
                    </ul>
                  </div>
                )
              })}
          </div>
        </div>
        <FooterSterne />
        <FooterSzene />
      </div>

      {/* Bottom Bar below the roofs: Copyright on left, legal links on right */}
      <div className="bg-(--boden) border-t border-border pt-6 pb-8">
        <div className="max-w-6xl mx-auto px-6 md:px-8 flex flex-col md:flex-row justify-between items-center gap-4 text-xs text-muted-foreground">
          <div className="flex items-center gap-4 flex-wrap justify-center md:justify-start">
            <span>© {process.env.NEXT_PUBLIC_BUILD_YEAR ?? new Date().getFullYear()} {BRAND_NAME}. Alle Rechte vorbehalten.</span>
          </div>
          
          {/* Inline right-aligned legal links with analytics tracking restored */}
          <div className="flex flex-wrap justify-center gap-6">
            <Link 
              href={ROUTES.PRIVACY} 
              className="hover:text-foreground transition-colors hover:underline"
              onClick={() => trackFooterLinkClicked("Datenschutz", "rechtliches", ROUTES.PRIVACY)}
            >
              Datenschutz
            </Link>
            <Link 
              href={ROUTES.TERMS} 
              className="hover:text-foreground transition-colors hover:underline"
              onClick={() => trackFooterLinkClicked("AGB", "rechtliches", ROUTES.TERMS)}
            >
              AGB
            </Link>
            <Link 
              href={ROUTES.IMPRESSUM} 
              className="hover:text-foreground transition-colors hover:underline"
              onClick={() => trackFooterLinkClicked("Impressum", "rechtliches", ROUTES.IMPRESSUM)}
            >
              Impressum
            </Link>
          </div>
        </div>
      </div>
    </footer>
  )
}
