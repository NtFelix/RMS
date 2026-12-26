import {
    getOrganizationSchema,
    getSoftwareApplicationSchema,
    getWebsiteSchema,
    getFAQSchema,
    getBreadcrumbSchema,
    getArticleSchema,
    getHowToSchema,
    getProductSchema,
} from '@/lib/seo/schema'
import { ROUTES, BASE_URL } from '@/lib/constants'

/**
 * Component to inject JSON-LD structured data into the page
 */
interface JsonLdProps {
    data: Record<string, unknown>
}

export function JsonLd({ data }: JsonLdProps) {
    return (
        <script
            type="application/ld+json"
            // nosemgrep: typescript.react.security.audit.react-dangerouslysetinnerhtml.react-dangerouslysetinnerhtml
            dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, '\\u003c') }}
        />
    )
}

/**
 * Organization JSON-LD - Rendered centrally in app/(landing)/layout.tsx
 */
export function OrganizationJsonLd() {
    return <JsonLd data={getOrganizationSchema()} />
}

/**
 * Software Application JSON-LD - Use on homepage and feature pages
 */
export function SoftwareApplicationJsonLd() {
    return <JsonLd data={getSoftwareApplicationSchema()} />
}

/**
 * Website JSON-LD - Use on homepage
 */
export function WebsiteJsonLd() {
    return <JsonLd data={getWebsiteSchema()} />
}

/**
 * FAQ JSON-LD - Use on pages with FAQs
 */
interface FAQJsonLdProps {
    faqs: Array<{ question: string; answer: string }>
}

export function FAQJsonLd({ faqs }: FAQJsonLdProps) {
    return <JsonLd data={getFAQSchema(faqs)} />
}

/**
 * Breadcrumb JSON-LD - Use on nested pages
 */
interface BreadcrumbJsonLdProps {
    items: Array<{ name: string; url: string }>
}

export function BreadcrumbJsonLd({ items }: BreadcrumbJsonLdProps) {
    return <JsonLd data={getBreadcrumbSchema(items)} />
}

/**
 * Article JSON-LD - Use on documentation/blog articles
 */
interface ArticleJsonLdProps {
    title: string
    description: string
    url: string
    datePublished: string
    dateModified?: string
    image?: string
}

export function ArticleJsonLd({
    title,
    description,
    url,
    datePublished,
    dateModified,
    image
}: ArticleJsonLdProps) {
    return (
        <JsonLd
            data={getArticleSchema(title, description, url, datePublished, dateModified, image)}
        />
    )
}

/**
 * HowTo JSON-LD - Use on tutorial/guide pages
 */
interface HowToJsonLdProps {
    name: string
    description: string
    steps: Array<{ name: string; text: string }>
    image?: string
}

export function HowToJsonLd({ name, description, steps, image }: HowToJsonLdProps) {
    return <JsonLd data={getHowToSchema(name, description, steps, image)} />
}

/**
 * Product JSON-LD - Use on pricing page
 */
interface ProductJsonLdProps {
    name: string
    description: string
    price: string
    priceCurrency?: string
}

export function ProductJsonLd({
    name,
    description,
    price,
    priceCurrency = 'EUR'
}: ProductJsonLdProps) {
    return (
        <JsonLd data={getProductSchema(name, description, price, priceCurrency)} />
    )
}

/**
 * Combined Schema for Homepage
 * Includes Website and SoftwareApplication schemas.
 * OrganizationJsonLd is rendered centrally in app/(landing)/layout.tsx.
 */
export function HomePageJsonLd() {
    return (
        <>
            <WebsiteJsonLd />
            <SoftwareApplicationJsonLd />
        </>
    )
}

/**
 * Combined Schema for Feature overview pages
 * OrganizationJsonLd is rendered centrally in app/(landing)/layout.tsx.
 */
export function FeaturePageJsonLd() {
    return (
        <>
            <SoftwareApplicationJsonLd />
        </>
    )
}

/**
 * Combined Schema for Pricing Page
 * Includes SoftwareApplication, FAQ, and Breadcrumb schemas.
 * OrganizationJsonLd is rendered centrally in app/(landing)/layout.tsx.
 */
interface PricingPageJsonLdProps {
    faqs: Array<{ question: string; answer: string }>
}

export function PricingPageJsonLd({ faqs }: PricingPageJsonLdProps) {
    const breadcrumbItems = [
        { name: 'Startseite', url: `${BASE_URL}${ROUTES.LANDING}` },
        { name: 'Preise', url: `${BASE_URL}${ROUTES.PRICING}` },
    ]

    return (
        <>
            <SoftwareApplicationJsonLd />
            <FAQJsonLd faqs={faqs} />
            <BreadcrumbJsonLd items={breadcrumbItems} />
        </>
    )
}

/**
 * Schema for Feature sub-pages with breadcrumbs
 * Use on /funktionen/* pages.
 * OrganizationJsonLd is rendered centrally in app/(landing)/layout.tsx.
 */
interface FeatureSubPageJsonLdProps {
    pageName: string
    pageUrl: string
}

export function FeatureSubPageJsonLd({ pageName, pageUrl }: FeatureSubPageJsonLdProps) {
    // Note: 'Funktionen' points to homepage since there's no /funktionen index page
    const breadcrumbItems = [
        { name: 'Startseite', url: `${BASE_URL}${ROUTES.LANDING}` },
        { name: pageName, url: pageUrl },
    ]

    return (
        <>
            <SoftwareApplicationJsonLd />
            <BreadcrumbJsonLd items={breadcrumbItems} />
        </>
    )
}

/**
 * Schema for Solutions sub-pages with breadcrumbs
 * Use on /loesungen/* pages.
 * OrganizationJsonLd is rendered centrally in app/(landing)/layout.tsx.
 */
interface SolutionSubPageJsonLdProps {
    pageName: string
    pageUrl: string
}

export function SolutionSubPageJsonLd({ pageName, pageUrl }: SolutionSubPageJsonLdProps) {
    // Note: No intermediate 'Lösungen' page exists, so we link directly from homepage
    const breadcrumbItems = [
        { name: 'Startseite', url: `${BASE_URL}${ROUTES.LANDING}` },
        { name: pageName, url: pageUrl },
    ]

    return (
        <>
            <SoftwareApplicationJsonLd />
            <BreadcrumbJsonLd items={breadcrumbItems} />
        </>
    )
}
