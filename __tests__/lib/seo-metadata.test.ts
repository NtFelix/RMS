import robots from '@/app/robots'
import { BASE_URL } from '@/lib/constants'
import {
    defaultMetadata,
    getBreadcrumbSchema,
    pageMetadata,
    privateNoindexMetadata,
} from '@/lib/seo'

describe('SEO & Metadata Configuration', () => {
    describe('defaultMetadata', () => {
        it('should NOT define a global default canonical to avoid false duplicates', () => {
            expect(defaultMetadata.alternates?.canonical).toBeUndefined()
        })
    })

    describe('pageMetadata for waitlist pages', () => {
        it('should define distinct title and canonical for browser-erweiterung', () => {
            expect(pageMetadata.wartelisteBrowserErweiterung.title).toContain('Browser-Erweiterung')
            expect(pageMetadata.wartelisteBrowserErweiterung.alternates?.canonical).toBe('/warteliste/browser-erweiterung')
        })

        it('should define distinct title and canonical for mobile-app', () => {
            expect(pageMetadata.wartelisteMobileApp.title).toContain('Mobile App')
            expect(pageMetadata.wartelisteMobileApp.alternates?.canonical).toBe('/warteliste/mobile-app')
        })
    })

    describe('pageMetadata for the MCP and API pages', () => {
        it.each([
            ['MCP-Server', pageMetadata.funktionenMcpServer, '/funktionen/mcp-server'],
            ['API', pageMetadata.funktionenApi, '/funktionen/api'],
        ])('should define title and canonical for %s', (name, metadata, canonical) => {
            expect(metadata.title).toContain(name)
            expect(metadata.alternates?.canonical).toBe(canonical)
        })
    })

    it('should not promise a 14-day trial for home and pricing during the preview phase', () => {
        for (const { description } of [pageMetadata.home, pageMetadata.preise]) {
            expect(description).toContain('Aktuell kostenlos nutzbar')
            expect(description).not.toContain('14 Tage')
        }
    })

    describe('privateNoindexMetadata', () => {
        it('should have index: false and follow: false', () => {
            expect(privateNoindexMetadata.robots).toEqual(
                expect.objectContaining({
                    index: false,
                    follow: false,
                    nocache: true,
                })
            )
        })
    })

    describe('robots() configuration', () => {
        it('should only disallow /api/ and keep private pages crawlable for noindex visibility', () => {
            const robotsResult = robots()
            const rules = Array.isArray(robotsResult.rules) ? robotsResult.rules[0] : robotsResult.rules

            expect(rules).toBeDefined()
            expect(rules?.disallow).toEqual(['/api/'])
            expect(rules?.allow).toEqual(['/', '/auth/login', '/auth/register'])
        })

        it('should disallow / when ROBOTS_INDEXING is false', () => {
            const originalEnv = process.env.ROBOTS_INDEXING
            process.env.ROBOTS_INDEXING = 'false'
            try {
                const robotsResult = robots()
                const rules = Array.isArray(robotsResult.rules) ? robotsResult.rules[0] : robotsResult.rules
                expect(rules?.disallow).toBe('/')
            } finally {
                if (originalEnv === undefined) {
                    delete process.env.ROBOTS_INDEXING
                } else {
                    process.env.ROBOTS_INDEXING = originalEnv
                }
            }
        })
    })

    describe('getBreadcrumbSchema', () => {
        it('should resolve relative URLs against BASE_URL', () => {
            const schema = getBreadcrumbSchema([
                { name: 'Startseite', url: '/' },
                { name: 'Nebenkostenabrechnung', url: pageMetadata.funktionenBetriebskosten.alternates?.canonical?.toString() ?? '' },
            ])

            expect(schema.itemListElement).toEqual([
                {
                    '@type': 'ListItem',
                    position: 1,
                    name: 'Startseite',
                    item: `${BASE_URL}/`,
                },
                {
                    '@type': 'ListItem',
                    position: 2,
                    name: 'Nebenkostenabrechnung',
                    item: `${BASE_URL}/funktionen/betriebskosten`,
                },
            ])
        })

        it('should preserve already-absolute URLs', () => {
            const schema = getBreadcrumbSchema([
                { name: 'Startseite', url: `${BASE_URL}/` },
                { name: 'Preise', url: `${BASE_URL}/preise` },
            ])

            expect(schema.itemListElement[0].item).toBe(`${BASE_URL}/`)
            expect(schema.itemListElement[1].item).toBe(`${BASE_URL}/preise`)
        })

        it('should omit item when url is empty or whitespace', () => {
            const schema = getBreadcrumbSchema([
                { name: 'Startseite', url: '/' },
                { name: 'Aktuelle Seite', url: '   ' },
            ])

            expect(schema.itemListElement[1]).toEqual({
                '@type': 'ListItem',
                position: 2,
                name: 'Aktuelle Seite',
            })
            expect('item' in schema.itemListElement[1]).toBe(false)
        })

        it('should omit item for malformed URLs and non-http(s) protocols', () => {
            const schema = getBreadcrumbSchema([
                { name: 'Malformed', url: 'http://[invalid' },
                { name: 'Javascript', url: 'javascript:alert(1)' },
                { name: 'Data', url: 'data:text/html,<h1>x</h1>' },
            ])

            for (const entry of schema.itemListElement) {
                expect('item' in entry).toBe(false)
            }
        })

        it('should produce valid absolute URLs for all feature and solution sub-pages', () => {
            const subPages = [
                pageMetadata.funktionenBetriebskosten,
                pageMetadata.funktionenFinanzverwaltung,
                pageMetadata.funktionenWohnungsverwaltung,
                pageMetadata.loesungenGrosse,
                pageMetadata.loesungenKleineMittlere,
                pageMetadata.loesungenPrivatvermieter,
            ]

            for (const meta of subPages) {
                const canonical = meta.alternates?.canonical?.toString() ?? ''
                const schema = getBreadcrumbSchema([
                    { name: 'Startseite', url: `${BASE_URL}/` },
                    { name: 'Seite', url: canonical },
                ])
                const itemUrl = schema.itemListElement[1].item
                expect(itemUrl).toBeDefined()
                expect(() => new URL(itemUrl as string)).not.toThrow()
                expect(itemUrl).toBe(`${BASE_URL}${canonical}`)
            }
        })
    })
})
