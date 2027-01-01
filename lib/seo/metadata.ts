import { Metadata } from 'next'
import { BASE_URL, BRAND_NAME, OG_IMAGE_URL, EXTERNAL_LINKS } from '@/lib/constants'
import { IS_PREVIEW_PHASE, PREVIEW_FREE_UNIT_LIMIT, PREVIEW_PHASE_COPY } from '@/lib/constants/preview-phase'

/**
 * Default metadata for the entire application.
 * This serves as a fallback for pages without specific metadata.
 */
export const defaultMetadata: Metadata = {
    metadataBase: new URL(BASE_URL),
    title: {
        default: `${BRAND_NAME} | Hausverwaltungssoftware für Vermieter`,
        template: `%s | ${BRAND_NAME}`,
    },
    description: `Mit Mietevo verwalten Sie Ihre Mietobjekte professionell. Automatische Betriebskostenabrechnungen, Mieterverwaltung und Finanzen - alles in einer Software. ${PREVIEW_PHASE_COPY.seo}`,
    keywords: [
        'Hausverwaltungssoftware',
        'Nebenkostenabrechnung Software',
        'Mietverwaltung',
        'Betriebskostenabrechnung',
        'Betriebskostenabrechnung erstellen',
        'Betriebskostenabrechnung Software',
        'Immobilienverwaltung',
        'Vermieter Software',
        'Hausverwaltung',
        'Mieterverwaltung',
        'Wohnungsverwaltung',
    ],
    authors: [{ name: BRAND_NAME }],
    creator: BRAND_NAME,
    publisher: BRAND_NAME,
    robots: {
        index: true,
        follow: true,
        googleBot: {
            index: true,
            follow: true,
            'max-video-preview': -1,
            'max-image-preview': 'large',
            'max-snippet': -1,
        },
    },
    openGraph: {
        type: 'website',
        locale: 'de_DE',
        url: BASE_URL,
        siteName: BRAND_NAME,
        title: `${BRAND_NAME} - Hausverwaltungssoftware für Vermieter`,
        description: 'Die moderne Lösung für Ihre Mietverwaltung und Betriebskostenabrechnung. Einfach, schnell und professionell.',
        images: [
            {
                url: OG_IMAGE_URL,
                width: 1200,
                height: 630,
                alt: `${BRAND_NAME} - Hausverwaltungssoftware`,
            },
        ],
    },
    twitter: {
        card: 'summary_large_image',
        title: `${BRAND_NAME} - Hausverwaltungssoftware für Vermieter`,
        description: 'Die moderne Lösung für Ihre Mietverwaltung und Betriebskostenabrechnung.',
        site: '@Mietevo',
        creator: '@Mietevo',
        images: [OG_IMAGE_URL],
    },
    verification: {
        // Add your verification codes here when available
        // google: 'your-google-verification-code',
        // yandex: 'your-yandex-verification-code',
    },
    category: 'Technology',
}

/**
 * Page-specific metadata configurations.
 * 
 * EXPLANATION (Step 3):
 * ---------------------
 * Each page should have unique, optimized metadata to:
 * 
 * 1. **title**: The page title shown in search results and browser tabs
 *    - Should include primary keyword near the beginning
 *    - Keep under 60 characters to avoid truncation
 *    - Format: "Primary Keyword | Brand Name" or descriptive title
 * 
 * 2. **description**: The meta description shown in search results
 *    - Should be compelling and include a call-to-action
 *    - Keep between 150-160 characters
 *    - Include primary and secondary keywords naturally
 * 
 * 3. **keywords**: Relevant keywords for the page
 *    - Include variations (singular/plural)
 *    - Include long-tail keywords
 *    - Don't stuff - keep it natural
 * 
 * 4. **openGraph/twitter**: Social sharing metadata
 *    - Ensures attractive previews when shared on social media
 *    - Increases click-through rate from social platforms
 * 
 * 5. **alternates.canonical**: The canonical URL
 *    - Prevents duplicate content issues
 *    - Tells search engines which URL is the "main" version
 */

/**
 * Standard metadata configuration for private/protected pages that must NOT be indexed.
 */
export const privateNoindexMetadata: Metadata = {
    robots: {
        index: false,
        follow: false,
        nocache: true,
        googleBot: {
            index: false,
            follow: false,
            noimageindex: true,
        },
    },
}

export const pageMetadata = {
    // Homepage
    home: {
        title: 'Hausverwaltungssoftware für Vermieter | Betriebskostenabrechnung einfach gemacht',
        description: `Mit Mietevo verwalten Sie Ihre Mietobjekte professionell. Automatische Betriebskostenabrechnungen, Mieterverwaltung und Finanzen - alles in einer Software. ${PREVIEW_PHASE_COPY.seo}`,
        keywords: [
            'Hausverwaltungssoftware',
            'Nebenkostenabrechnung erstellen',
            'Betriebskostenabrechnung erstellen',
            'Mietverwaltung Software',
            'Betriebskostenabrechnung Software',
            'Immobilienverwaltung',
            'Vermieter Software',
            'Hausverwaltung online',
        ],
        openGraph: {
            title: 'Mietevo - Hausverwaltungssoftware für Vermieter',
            description: 'Die moderne Lösung für Ihre Mietverwaltung und Betriebskostenabrechnung. Einfach, schnell und professionell.',
        },
        alternates: {
            canonical: '/',
        },
    } satisfies Metadata,

    // Preise (Pricing)
    preise: {
        title: 'Preise & Tarife | Hausverwaltungssoftware',
        description: `Alle Tarife für Privatvermieter und Hausverwaltungen im Vergleich. Der Preis richtet sich nach der Zahl der Wohnungen. ${PREVIEW_PHASE_COPY.seo}`,
        keywords: [
            'Hausverwaltungssoftware Kosten',
            'Mietverwaltung Preise',
            'Nebenkostenabrechnung Software Preis',
            'Hausverwaltung Software günstig',
            'Immobilienverwaltung Kosten',
        ],
        openGraph: {
            title: 'Preise & Tarife | Mietevo Hausverwaltungssoftware',
            description: 'Transparente Preismodelle für Privatvermieter und Hausverwaltungen. Keine versteckten Kosten.',
            url: `${BASE_URL}/preise`,
        },
        alternates: {
            canonical: '/preise',
        },
    } satisfies Metadata,

    // Funktionen - Betriebskosten
    funktionenBetriebskosten: {
        title: 'Betriebskostenabrechnung Software – Zähler & PDF',
        description: IS_PREVIEW_PHASE
            ? `Betriebskostenabrechnung in Minuten: Umlageschlüssel, Zählerverwaltung, Leerstand & PDF-Export. Aktuell bis ${PREVIEW_FREE_UNIT_LIMIT} Wohnungen kostenlos – keine Kreditkarte.`
            : 'Betriebskostenabrechnung in Minuten: Umlageschlüssel, Zählerverwaltung, Leerstand & PDF-Export. 14 Tage kostenlos testen – keine Kreditkarte.',
        keywords: [
            'Betriebskostenabrechnung Software',
            'Nebenkostenabrechnung erstellen',
            'Zählerverwaltung',
            'Zählerdatenerfassung',
            'Zählerstände erfassen',
            'Betriebskosten abrechnen',
            'Nebenkostenabrechnung Programm',
            'Nebenkostenabrechnung Vorlage',
            'Wasserkostenabrechnung',
            'Umlageschlüssel berechnen',
        ],
        openGraph: {
            title: 'Betriebskostenabrechnung Software – Zähler & PDF | Mietevo',
            description: IS_PREVIEW_PHASE
                ? `Betriebskostenabrechnung in Minuten: Umlageschlüssel, Zählerverwaltung, Leerstand & PDF-Export. Aktuell bis ${PREVIEW_FREE_UNIT_LIMIT} Wohnungen kostenlos – keine Kreditkarte.`
                : 'Betriebskostenabrechnung in Minuten: Umlageschlüssel, Zählerverwaltung, Leerstand & PDF-Export. 14 Tage kostenlos testen – keine Kreditkarte.',
            url: `${BASE_URL}/funktionen/betriebskosten`,
        },
        alternates: {
            canonical: '/funktionen/betriebskosten',
        },
    } satisfies Metadata,

    // Funktionen - MCP-Server
    funktionenMcpServer: {
        title: 'MCP-Server für die Hausverwaltung | Claude, ChatGPT und Cursor verbinden',
        description: 'Verbinden Sie Ihren KI-Assistenten mit Mietevo. Für Immobilien, Mieter, Finanzen und Zähler legen Sie einzeln fest, was er darf.',
        keywords: [
            'MCP-Server Hausverwaltung',
            'KI Hausverwaltung',
            'Claude Hausverwaltung',
            'ChatGPT Vermieter',
            'KI-Assistent Vermietung',
        ],
        openGraph: {
            title: 'MCP-Server | Mietevo',
            description: 'Claude, ChatGPT oder Cursor arbeiten mit Ihren Mietevo-Daten. Sie bestimmen, was der Assistent sieht.',
            url: `${BASE_URL}/funktionen/mcp-server`,
        },
        alternates: {
            canonical: '/funktionen/mcp-server',
        },
    } satisfies Metadata,

    // Funktionen - API
    funktionenApi: {
        title: 'API für die Hausverwaltung | REST-Schnittstelle',
        description: 'Lesen und schreiben Sie Häuser, Wohnungen, Mieter, Finanzen, Aufgaben und Zählerstände über die Mietevo-API. REST, JSON und Schlüssel mit einzelnen Rechten.',
        keywords: [
            'Hausverwaltung API',
            'Immobilienverwaltung Schnittstelle',
            'REST API Hausverwaltung',
            'Zählerstände API',
        ],
        openGraph: {
            title: 'API | Mietevo',
            description: 'Sieben Endpunkte für Ihre eigenen Programme, mit Schlüsseln und einzelnen Rechten.',
            url: `${BASE_URL}/funktionen/api`,
        },
        alternates: {
            canonical: '/funktionen/api',
        },
    } satisfies Metadata,

    // Funktionen - Wohnungsverwaltung
    funktionenWohnungsverwaltung: {
        title: IS_PREVIEW_PHASE
            ? 'Wohnungsverwaltung Software – digital & kostenlos'
            : 'Wohnungsverwaltung Software – einfach & digital',
        description: IS_PREVIEW_PHASE
            ? `Digitale Immobilienverwaltung Software: Wohnungen, Mieter, Mietverträge, Kautionen & Dokumente. Aktuell bis ${PREVIEW_FREE_UNIT_LIMIT} Wohnungen kostenlos – keine Kreditkarte.`
            : 'Digitale Immobilienverwaltung Software: Wohnungen, Mieter, Mietverträge, Kautionen & Dokumente. 14 Tage kostenlos testen – keine Kreditkarte.',
        keywords: [
            'Wohnungsverwaltung',
            'Wohnungsverwaltung Software',
            'Immobilienverwaltung Software',
            'Immobilienverwaltung Software kostenlos',
            'Software für Immobilienverwaltung',
            'Immobilienverwaltung online',
            'Mietobjekte verwalten',
            'Hausverwaltung digital',
            'Wohnungen verwalten Software',
            'Mietvertragsverwaltung',
            'Kautionen verwalten',
            'Dokumentenverwaltung Immobilien',
        ],
        openGraph: {
            title: IS_PREVIEW_PHASE
                ? 'Wohnungsverwaltung Software – digital & kostenlos | Mietevo'
                : 'Wohnungsverwaltung Software – einfach & digital | Mietevo',
            description: IS_PREVIEW_PHASE
                ? `Digitale Immobilienverwaltung Software: Wohnungen, Mieter, Mietverträge, Kautionen & Dokumente. Aktuell bis ${PREVIEW_FREE_UNIT_LIMIT} Wohnungen kostenlos – keine Kreditkarte.`
                : 'Digitale Immobilienverwaltung Software: Wohnungen, Mieter, Mietverträge, Kautionen & Dokumente. 14 Tage kostenlos testen – keine Kreditkarte.',
            url: `${BASE_URL}/funktionen/wohnungsverwaltung`,
        },
        alternates: {
            canonical: '/funktionen/wohnungsverwaltung',
        },
    } satisfies Metadata,

    // Funktionen - Finanzverwaltung
    funktionenFinanzverwaltung: {
        title: IS_PREVIEW_PHASE
            ? 'Finanzverwaltung für Vermieter – kostenlos starten'
            : 'Finanzverwaltung für Vermieter – Mieten & Cashflow',
        description: IS_PREVIEW_PHASE
            ? `Mieteinnahmen, Ausgaben & Cashflow im Blick: Diagramme, Jahresprognose & CSV-Export für die Steuer. Aktuell bis ${PREVIEW_FREE_UNIT_LIMIT} Wohnungen kostenlos – keine Kreditkarte.`
            : 'Mieteinnahmen, Ausgaben & Cashflow im Blick: Diagramme, Jahresprognose & CSV-Export für die Steuer. 14 Tage kostenlos testen – keine Kreditkarte.',
        keywords: [
            'Finanzverwaltung Vermieter',
            'Mieteinnahmen verwalten',
            'Mietzahlungen verwalten',
            'Immobilien Buchhaltung',
            'Cashflow Immobilie',
            'Vermieter Steuererklärung',
            'Mieteinnahmen erfassen',
            'Ausgaben Immobilien',
            'CSV Export Vermieter',
            'Rendite Berechnung Immobilie',
        ],
        openGraph: {
            title: IS_PREVIEW_PHASE
                ? 'Finanzverwaltung für Vermieter – kostenlos starten | Mietevo'
                : 'Finanzverwaltung für Vermieter – Mieten & Cashflow | Mietevo',
            description: IS_PREVIEW_PHASE
                ? `Mieteinnahmen, Ausgaben & Cashflow im Blick: Diagramme, Jahresprognose & CSV-Export für die Steuer. Aktuell bis ${PREVIEW_FREE_UNIT_LIMIT} Wohnungen kostenlos – keine Kreditkarte.`
                : 'Mieteinnahmen, Ausgaben & Cashflow im Blick: Diagramme, Jahresprognose & CSV-Export für die Steuer. 14 Tage kostenlos testen – keine Kreditkarte.',
            url: `${BASE_URL}/funktionen/finanzverwaltung`,
        },
        alternates: {
            canonical: '/funktionen/finanzverwaltung',
        },
    } satisfies Metadata,

    // Lösungen - Privatvermieter
    loesungenPrivatvermieter: {
        title: 'Hausverwaltungssoftware für Privatvermieter | Einfach & Günstig',
        description: 'Die einfache Lösung für private Vermieter. Betriebskostenabrechnung, Mieterverwaltung, Finanzen. Ohne Vorkenntnisse sofort loslegen. Ideal für 1-10 Wohnungen.',
        keywords: [
            'Hausverwaltung Privatvermieter',
            'Software für private Vermieter',
            'Betriebskostenabrechnung Privatvermieter',
            'Nebenkostenabrechnung Privatvermieter',
            'Mietverwaltung privat',
            'Vermieter Software einfach',
            'kleine Vermietung Software',
        ],
        openGraph: {
            title: 'Hausverwaltungssoftware für Privatvermieter | Mietevo',
            description: 'Die einfache Lösung für private Vermieter. Ohne Vorkenntnisse sofort loslegen.',
            url: `${BASE_URL}/loesungen/privatvermieter`,
        },
        alternates: {
            canonical: '/loesungen/privatvermieter',
        },
    } satisfies Metadata,

    // Lösungen - Kleine/Mittlere Hausverwaltungen
    loesungenKleineMittlere: {
        title: 'Software für kleine & mittlere Hausverwaltungen',
        description: 'Professionelle Hausverwaltungssoftware für wachsende Portfolios. Skalierbar, effizient und bezahlbar. Ideal für 10-100 Einheiten.',
        keywords: [
            'Hausverwaltung Software mittelstand',
            'Hausverwaltungsprogramm',
            'WEG Verwaltung Software',
            'Immobilienverwaltung mittelstand',
            'professionelle Hausverwaltung',
        ],
        openGraph: {
            title: 'Software für kleine & mittlere Hausverwaltungen | Mietevo',
            description: 'Professionelle Hausverwaltungssoftware für wachsende Portfolios. Skalierbar und effizient.',
            url: `${BASE_URL}/loesungen/kleine-mittlere-hausverwaltungen`,
        },
        alternates: {
            canonical: '/loesungen/kleine-mittlere-hausverwaltungen',
        },
    } satisfies Metadata,

    // Lösungen - Große Hausverwaltungen
    loesungenGrosse: {
        title: 'Enterprise Hausverwaltungssoftware | Große Portfolios',
        description: 'Enterprise-Lösung für große Hausverwaltungen. Umfassende Funktionen, Multi-User, API-Zugang. Für Portfolios ab 100 Einheiten.',
        keywords: [
            'Enterprise Hausverwaltung',
            'Hausverwaltung große Portfolios',
            'professionelle Immobilienverwaltung',
            'Hausverwaltung Multi-User',
            'Hausverwaltung API',
        ],
        openGraph: {
            title: 'Enterprise Hausverwaltungssoftware | Mietevo',
            description: 'Enterprise-Lösung für große Hausverwaltungen. Umfassende Funktionen für große Portfolios.',
            url: `${BASE_URL}/loesungen/grosse-hausverwaltungen`,
        },
        alternates: {
            canonical: '/loesungen/grosse-hausverwaltungen',
        },
    } satisfies Metadata,

    // Datenschutz
    datenschutz: {
        title: 'Datenschutzerklärung',
        description: 'Datenschutzerklärung von Mietevo. Informationen zur Verarbeitung personenbezogener Daten gemäß DSGVO.',
        robots: {
            index: true,
            follow: true,
        },
        alternates: {
            canonical: '/datenschutz',
        },
    } satisfies Metadata,

    // AGB
    agb: {
        title: 'Allgemeine Geschäftsbedingungen (AGB)',
        description: 'Allgemeine Geschäftsbedingungen für die Nutzung von Mietevo. Rechtliche Rahmenbedingungen für unsere Hausverwaltungssoftware.',
        robots: {
            index: true,
            follow: true,
        },
        alternates: {
            canonical: '/agb',
        },
    } satisfies Metadata,

    // =====================
    // AUTH PAGES
    // =====================

    // Login page - indexed with optimized metadata
    authLogin: {
        title: 'Anmelden | Login zur Hausverwaltungssoftware',
        description: 'Melden Sie sich bei Mietevo an und verwalten Sie Ihre Immobilien. Zugriff auf Betriebskostenabrechnungen, Mieterverwaltung und Finanzen.',
        keywords: [
            'Mietevo Login',
            'Hausverwaltung anmelden',
            'Mietverwaltung Login',
            'Vermieter Software Login',
        ],
        openGraph: {
            title: 'Anmelden | Mietevo Hausverwaltungssoftware',
            description: 'Melden Sie sich an und verwalten Sie Ihre Immobilien professionell.',
            url: `${BASE_URL}/auth/login`,
        },
        alternates: {
            canonical: '/auth/login',
        },
    } satisfies Metadata,

    // Register page - indexed with optimized metadata
    authRegister: {
        title: 'Kostenlos registrieren | Account erstellen',
        description: 'Erstellen Sie Ihr kostenloses Mietevo-Konto. 14 Tage kostenlos testen, keine Kreditkarte erforderlich. Starten Sie jetzt mit der professionellen Immobilienverwaltung.',
        keywords: [
            'Mietevo registrieren',
            'Hausverwaltungssoftware kostenlos',
            'Mietverwaltung testen',
            'Vermieter Software kostenlos testen',
            'Nebenkostenabrechnung kostenlos',
        ],
        openGraph: {
            title: 'Kostenlos registrieren | Mietevo',
            description: '14 Tage kostenlos testen. Keine Kreditkarte erforderlich. Jederzeit kündbar.',
            url: `${BASE_URL}/auth/register`,
        },
        alternates: {
            canonical: '/auth/register',
        },
    } satisfies Metadata,

    // Reset password page - noindex (sensitive)
    authResetPassword: {
        title: 'Passwort zurücksetzen',
        description: 'Setzen Sie Ihr Mietevo-Passwort zurück. Wir senden Ihnen einen Link per E-Mail.',
        robots: {
            index: false,
            follow: false,
            nocache: true,
        },
    } satisfies Metadata,

    // Verify email page - noindex (transient page)
    authVerifyEmail: {
        title: 'E-Mail bestätigen',
        description: 'Bestätigen Sie Ihre E-Mail-Adresse, um Ihr Mietevo-Konto zu aktivieren.',
        robots: {
            index: false,
            follow: false,
            nocache: true,
        },
    } satisfies Metadata,

    // Update password page - noindex (sensitive)
    authUpdatePassword: {
        title: 'Neues Passwort festlegen',
        description: 'Legen Sie ein neues Passwort für Ihr Mietevo-Konto fest.',
        robots: {
            index: false,
            follow: false,
            nocache: true,
        },
    } satisfies Metadata,

    // Warteliste - Browser-Erweiterung
    wartelisteBrowserErweiterung: {
        title: 'Warteliste: Browser-Erweiterung',
        description: 'Melden Sie sich für die Warteliste unserer Browser-Erweiterung an. Schneller Zugriff auf Mietverwaltung und Abrechnungen direkt im Browser.',
        openGraph: {
            title: 'Warteliste: Browser-Erweiterung | Mietevo',
            description: 'Melden Sie sich für die Warteliste unserer Browser-Erweiterung an.',
            url: `${BASE_URL}/warteliste/browser-erweiterung`,
        },
        alternates: {
            canonical: '/warteliste/browser-erweiterung',
        },
    } satisfies Metadata,

    // Warteliste - Mobile App
    wartelisteMobileApp: {
        title: 'Warteliste: Mobile App',
        description: 'Melden Sie sich für die Warteliste der mobilen Mietevo-App an. Immobilienverwaltung, Zählerstände und Aufgaben von unterwegs verwalten.',
        openGraph: {
            title: 'Warteliste: Mobile App | Mietevo',
            description: 'Melden Sie sich für die Warteliste der mobilen Mietevo-App an.',
            url: `${BASE_URL}/warteliste/mobile-app`,
        },
        alternates: {
            canonical: '/warteliste/mobile-app',
        },
    } satisfies Metadata,

    // Checkout - noindex (private, transactional)
    checkout: {
        ...privateNoindexMetadata,
        title: 'Checkout',
    } satisfies Metadata,

    // Subscription locked - noindex (private)
    subscriptionLocked: {
        ...privateNoindexMetadata,
        title: 'Abo gesperrt',
    } satisfies Metadata,

    // Kontolöschung vorgemerkt - noindex (private)
    kontoLoeschung: {
        ...privateNoindexMetadata,
        title: 'Kontolöschung vorgemerkt',
    } satisfies Metadata,

    // Einladung annehmen - noindex (private)
    einladungAnnehmen: {
        ...privateNoindexMetadata,
        title: 'Einladung annehmen',
    } satisfies Metadata,
}

