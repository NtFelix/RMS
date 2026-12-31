import { MetadataRoute } from 'next'
import { ROUTES } from '@/lib/constants'
import { getFeatureFlagsForSEO } from '@/lib/posthog-feature-flags'


const BASE_URL = process.env.NEXT_PUBLIC_BASE_URL || 'https://mietevo.de'

// Static last modified date for pages that don't change frequently
// Update this when making significant content changes to static pages
const STATIC_PAGES_LAST_MODIFIED = new Date('2026-12-24')

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
    // Fetch feature flags from PostHog at build time
    // This ensures sitemap content matches what's visible in the UI
    const featureFlags = await getFeatureFlagsForSEO()

    // Static pages with their priorities and change frequencies
    const staticPages: MetadataRoute.Sitemap = [
        {
            url: BASE_URL,
            lastModified: STATIC_PAGES_LAST_MODIFIED,
            changeFrequency: 'weekly',
            priority: 1.0,
        },
        {
            url: `${BASE_URL}/preise`,
            lastModified: STATIC_PAGES_LAST_MODIFIED,
            changeFrequency: 'monthly',
            priority: 0.9,
        },
        // Funktionen (Features) - Always visible
        {
            url: `${BASE_URL}/funktionen/betriebskosten`,
            lastModified: STATIC_PAGES_LAST_MODIFIED,
            changeFrequency: 'monthly',
            priority: 0.8,
        },
        {
            url: `${BASE_URL}/funktionen/wohnungsverwaltung`,
            lastModified: STATIC_PAGES_LAST_MODIFIED,
            changeFrequency: 'monthly',
            priority: 0.8,
        },
        {
            url: `${BASE_URL}/funktionen/finanzverwaltung`,
            lastModified: STATIC_PAGES_LAST_MODIFIED,
            changeFrequency: 'monthly',
            priority: 0.8,
        },
        // MCP-Server und API - Controlled by 'show-mcp-server' and 'show-api' PostHog feature flags
        ...(featureFlags.showMcpServer ? [
            {
                url: `${BASE_URL}${ROUTES.FEATURES_MCP_SERVER}`,
                lastModified: STATIC_PAGES_LAST_MODIFIED,
                changeFrequency: 'monthly' as const,
                priority: 0.8,
            },
        ] : []),
        ...(featureFlags.showApi ? [
            {
                url: `${BASE_URL}${ROUTES.FEATURES_API}`,
                lastModified: STATIC_PAGES_LAST_MODIFIED,
                changeFrequency: 'monthly' as const,
                priority: 0.8,
            },
        ] : []),
        // Lösungen (Solutions) - Controlled by 'show-loesungen-dropdown' PostHog feature flag
        ...(featureFlags.showLoesungen ? [
            {
                url: `${BASE_URL}/loesungen/privatvermieter`,
                lastModified: STATIC_PAGES_LAST_MODIFIED,
                changeFrequency: 'monthly' as const,
                priority: 0.8,
            },
            {
                url: `${BASE_URL}/loesungen/kleine-mittlere-hausverwaltungen`,
                lastModified: STATIC_PAGES_LAST_MODIFIED,
                changeFrequency: 'monthly' as const,
                priority: 0.8,
            },
            {
                url: `${BASE_URL}/loesungen/grosse-hausverwaltungen`,
                lastModified: STATIC_PAGES_LAST_MODIFIED,
                changeFrequency: 'monthly' as const,
                priority: 0.8,
            },
        ] : []),
        // Warteliste - Controlled by 'show-produkte-dropdown' PostHog feature flag
        ...(featureFlags.showProdukte ? [
            {
                url: `${BASE_URL}/warteliste/browser-erweiterung`,
                lastModified: STATIC_PAGES_LAST_MODIFIED,
                changeFrequency: 'monthly' as const,
                priority: 0.5,
            },
            {
                url: `${BASE_URL}/warteliste/mobile-app`,
                lastModified: STATIC_PAGES_LAST_MODIFIED,
                changeFrequency: 'monthly' as const,
                priority: 0.5,
            },
        ] : []),
        // Registration page (important for conversions)
        {
            url: `${BASE_URL}/auth/register`,
            lastModified: STATIC_PAGES_LAST_MODIFIED,
            changeFrequency: 'monthly',
            priority: 0.7,
        },
    ]

    return staticPages
}
