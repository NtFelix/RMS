import fs from 'fs'
import path from 'path'
import React from 'react'
import { render } from '@testing-library/react'

jest.mock('@/app/modern/components/navigation', () => ({
    __esModule: true,
    default: () => <nav data-testid="navigation" />,
}))

jest.mock('@/app/modern/components/footer', () => ({
    __esModule: true,
    default: () => <footer data-testid="footer" />,
}))

jest.mock('@/components/ui/toaster', () => ({
    Toaster: () => null,
}))

jest.mock('next-themes', () => ({
    ThemeProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}))

jest.mock('@/app/(landing)/landing-content', () => ({
    __esModule: true,
    default: () => <div data-testid="landing-content" />,
}))

import LandingLayout from '@/app/(landing)/layout'
import LandingHomePage from '@/app/(landing)/page'
import PreiseLayout from '@/app/(landing)/preise/layout'
import { faqItems } from '@/app/modern/components/preis-geschichte/faq-eintraege'
import {
    FeaturePageJsonLd,
    FeatureSubPageJsonLd,
    HomePageJsonLd,
    PricingPageJsonLd,
    SolutionSubPageJsonLd,
} from './json-ld'

function getJsonLdTypes(container: HTMLElement): string[] {
    const scripts = Array.from(container.querySelectorAll('script[type="application/ld+json"]'))
    return scripts.map((script) => {
        const parsed = JSON.parse(script.textContent || '{}') as { '@type'?: string }
        return parsed['@type'] ?? ''
    })
}

function countType(types: string[], target: string): number {
    return types.filter((type) => type === target).length
}

describe('JSON-LD components and landing deduplication', () => {
    it('keeps components/seo/json-ld.tsx as a Server Component without "use client"', () => {
        const filePath = path.join(process.cwd(), 'components/seo/json-ld.tsx')
        const source = fs.readFileSync(filePath, 'utf-8')

        expect(source).not.toMatch(/^\s*['"]use client['"]/m)
    })

    it('renders exactly one Organization and no WebSite/SoftwareApplication in LandingLayout', () => {
        const { container } = render(
            <LandingLayout>
                <div>Unterseite</div>
            </LandingLayout>
        )

        const types = getJsonLdTypes(container)
        expect(countType(types, 'Organization')).toBe(1)
        expect(countType(types, 'WebSite')).toBe(0)
        expect(countType(types, 'SoftwareApplication')).toBe(0)
    })

    it('renders Organization, WebSite, and SoftwareApplication once each for LandingLayout + Homepage', () => {
        const { container } = render(
            <LandingLayout>
                <LandingHomePage />
            </LandingLayout>
        )

        const types = getJsonLdTypes(container)
        expect(countType(types, 'Organization')).toBe(1)
        expect(countType(types, 'WebSite')).toBe(1)
        expect(countType(types, 'SoftwareApplication')).toBe(1)
    })

    it('does not include Organization in HomePageJsonLd or FeaturePageJsonLd', () => {
        const home = render(<HomePageJsonLd />)
        const homeTypes = getJsonLdTypes(home.container)
        expect(countType(homeTypes, 'Organization')).toBe(0)
        expect(countType(homeTypes, 'WebSite')).toBe(1)
        expect(countType(homeTypes, 'SoftwareApplication')).toBe(1)

        const feature = render(<FeaturePageJsonLd />)
        const featureTypes = getJsonLdTypes(feature.container)
        expect(countType(featureTypes, 'Organization')).toBe(0)
        expect(countType(featureTypes, 'SoftwareApplication')).toBe(1)
    })

    it('does not duplicate Organization in PricingPageJsonLd', () => {
        const { container } = render(
            <LandingLayout>
                <PricingPageJsonLd faqs={[{ question: 'Frage?', answer: 'Antwort.' }]} />
            </LandingLayout>
        )

        const types = getJsonLdTypes(container)
        expect(countType(types, 'Organization')).toBe(1)
        expect(countType(types, 'WebSite')).toBe(0)
        expect(countType(types, 'SoftwareApplication')).toBe(1)
        expect(countType(types, 'FAQPage')).toBe(1)
        expect(countType(types, 'BreadcrumbList')).toBe(1)
    })

    it('does not duplicate Organization in FeatureSubPageJsonLd', () => {
        const { container } = render(
            <LandingLayout>
                <FeatureSubPageJsonLd
                    pageName="Betriebskosten"
                    pageUrl="https://mietevo.de/funktionen/betriebskosten"
                />
            </LandingLayout>
        )

        const types = getJsonLdTypes(container)
        expect(countType(types, 'Organization')).toBe(1)
        expect(countType(types, 'WebSite')).toBe(0)
        expect(countType(types, 'SoftwareApplication')).toBe(1)
        expect(countType(types, 'BreadcrumbList')).toBe(1)
    })

    it('does not duplicate Organization in SolutionSubPageJsonLd', () => {
        const { container } = render(
            <LandingLayout>
                <SolutionSubPageJsonLd
                    pageName="Privatvermieter"
                    pageUrl="https://mietevo.de/loesungen/privatvermieter"
                />
            </LandingLayout>
        )

        const types = getJsonLdTypes(container)
        expect(countType(types, 'Organization')).toBe(1)
        expect(countType(types, 'WebSite')).toBe(0)
        expect(countType(types, 'SoftwareApplication')).toBe(1)
        expect(countType(types, 'BreadcrumbList')).toBe(1)
    })

    it('imports faqItems on /preise from a server-safe module and renders FAQPage entries', () => {
        const faqItemsPath = path.join(process.cwd(), 'app/modern/components/preis-geschichte/faq-eintraege.ts')
        const faqItemsSource = fs.readFileSync(faqItemsPath, 'utf-8')
        expect(faqItemsSource).not.toMatch(/^\s*['"]use client['"]/m)

        const preiseLayoutPath = path.join(process.cwd(), 'app/(landing)/preise/layout.tsx')
        const preiseLayoutSource = fs.readFileSync(preiseLayoutPath, 'utf-8')
        expect(preiseLayoutSource).toContain('@/app/modern/components/preis-geschichte/faq-eintraege')

        const { container } = render(
            <LandingLayout>
                <PreiseLayout>
                    <div>Preise</div>
                </PreiseLayout>
            </LandingLayout>
        )

        const scripts = Array.from(container.querySelectorAll('script[type="application/ld+json"]'))
        const parsed = scripts.map((s) => JSON.parse(s.textContent || '{}') as { '@type'?: string; mainEntity?: unknown[] })
        const faqSchema = parsed.find((entry) => entry['@type'] === 'FAQPage')
        expect(faqSchema).toBeDefined()
        expect(faqSchema?.mainEntity).toHaveLength(faqItems.length)
        expect(parsed.filter((entry) => entry['@type'] === 'Organization')).toHaveLength(1)
    })
})
