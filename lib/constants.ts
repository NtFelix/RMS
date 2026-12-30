export const BERECHNUNGSART_OPTIONS = [
  { value: 'pro Flaeche', label: 'pro Fläche' },
  { value: 'pro Mieter', label: 'pro Mieter' },
  { value: 'pro Wohnung', label: 'pro Wohnung' },
  { value: 'nach Rechnung', label: 'nach Rechnung' },
] as const;

export type BerechnungsartValue = typeof BERECHNUNGSART_OPTIONS[number]['value'];

// You can also export an array of the values if that's useful
export const BERECHNUNGSART_VALUES = BERECHNUNGSART_OPTIONS.map(opt => opt.value);

// German month names (Januar … Dezember), shared across the finance/betriebskosten UI
export const GERMAN_MONTHS = [
  'Januar', 'Februar', 'März', 'April', 'Mai', 'Juni',
  'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember',
] as const;

// Supabase PWA images storage URL
export const PWA_IMAGES_URL = 'https://ocubnwzybybcbrhsnqqs.supabase.co/storage/v1/object/public/pwa-images';

// Logo: rounded tile with the house mark, tuned for small sizes. Relative, so only for use inside the app;
// scripts/generate-icons.mjs writes it. For the blinking version see components/brand/mietevo-icon.tsx
export const LOGO_URL = '/icons/mietevo.svg';

// SEO Image URLs - using Supabase storage for reliable crawlability
export const OG_IMAGE_URL = `${PWA_IMAGES_URL}/cover.avif`;

// Brand Name
export const BRAND_NAME_PART_1 = 'Miet';
export const BRAND_NAME_PART_2 = 'evo';
export const BRAND_NAME = `${BRAND_NAME_PART_1}${BRAND_NAME_PART_2}`;
export const SUPPORT_EMAIL = "support@mietevo.de";
export const INFO_EMAIL = "info@mietevo.de";
// DEPRECATED: Use SUPPORT_EMAIL or INFO_EMAIL directly.
// For backward compatibility, CONTACT_EMAIL now aliases INFO_EMAIL (it was previously SUPPORT_EMAIL).
export const CONTACT_EMAIL = INFO_EMAIL;

// Centralized media query breakpoints
export const TABLET_BREAKPOINT = '(max-width: 1023px)';

// Base URL - centralized to ensure consistency across all environments
export const BASE_URL = process.env.NEXT_PUBLIC_BASE_URL || 'https://mietevo.de';

// Logo as an absolute PNG address, for search engines and for icons that are stored or shown outside the app
export const LOGO_PNG_URL = `${BASE_URL}/icons/mietevo-512.png`;

// Website domain (without protocol) - for display in legal pages
export const WEBSITE_DOMAIN = 'mietevo.de';


// Allowed MIME types for image preview in chat attachments
export const ALLOWED_IMAGE_MIME_TYPES = new Set(["image/png", "image/jpeg", "image/webp", "image/gif"]);

// Feature flags removed as functionality is now standard
// PostHog feature flag keys - centralized to prevent magic strings
export const POSTHOG_FEATURE_FLAGS = {
  // Pricing page
  SHOW_WAITLIST_BUTTON: 'show-waitlist-button',
  // Navigation
  DOCUMENTS_TAB_ACCESS: 'documents_tab_access',
  MAILS_TAB: 'mails-tab',
  // Kontakte (GH-30): Personenverzeichnis. UX only, Rechte prüfen Server und Datenbank.
  KONTAKTE_SEITE: 'kontakte-seite',
  // Features
  TEMPLATE_MODAL_ENABLED: 'template-modal-enabled',
  CREATE_FILE_OPTION: 'create-file-option',
  DARK_MODE: 'dark-mode',
  AI_DOCUMENTATION_MODE: 'ai-documentation-mode',
  MIETEVO_AI_AGENT: 'mietevo-ai-agent',
  // Kautionsmanagement (GH-6): boolesches Flag mit JSON-Payload, siehe lib/kautionen-flag.ts
  ADVANCED_KAUTIONSMANAGEMENT: 'advanced-kautionsmanagment',
  // Mietverhältnis und Miethistorie (GH-17): nur UX, Rechte bleiben in der Datenbank, siehe hooks/use-mietverhaeltnis-flag.ts
  MIETVERHAELTNIS_MIETHISTORIE: 'mietverhaeltnis-miethistorie',
  // Bedingte Blöcke in Vorlagen: steuert nur die Toolbar-Schaltfläche; Laden, Versand und Auswertung gespeicherter Blöcke laufen immer, siehe hooks/use-vorlagen-bedingungen-flag.ts
  VORLAGEN_BEDINGUNGEN: 'vorlagen-bedingungen',
  // Sidebar features
  SUPPORT_BUTTON: 'support-button',
  NOTIFICATION_CENTER: 'notification-center',
  // Landing page
  SHOW_PRODUKTE_DROPDOWN: 'show-produkte-dropdown',
  SHOW_LOESUNGEN_DROPDOWN: 'show-loesungen-dropdown',
  // Seiten /funktionen/mcp-server und /funktionen/api samt aller Verweise darauf
  SHOW_MCP_SERVER: 'show-mcp-server',
  SHOW_API: 'show-api',
  // Auth features
  AUTH_PASSKEY: 'auth-passkey',
} as const;

// Application routes - centralized to prevent hardcoded paths
export const ROUTES = {
  // Auth
  LOGIN: '/auth/login',
  REGISTER: '/auth/register',
  RESET_PASSWORD: '/auth/reset-password',
  UPDATE_PASSWORD: '/auth/update-password',
  // API - OAuth callbacks
  API_OUTLOOK_CALLBACK: '/api/auth/outlook/callback',
  // Dashboard
  HOME: '/dashboard',
  SEARCH: '/suche',
  PROPERTIES: '/objekte',
  TENANTS: '/mieter',
  FINANCES: '/finanzen',
  DOCUMENTS: '/dateien',
  SETTINGS: '/einstellungen',
  // Landing
  LANDING: '/',
  PRICING: '/preise',
  FEATURES: '/funktionen',
  FEATURES_WOHNUNGSVERWALTUNG: '/funktionen/wohnungsverwaltung',
  FEATURES_FINANZVERWALTUNG: '/funktionen/finanzverwaltung',
  FEATURES_BETRIEBSKOSTEN: '/funktionen/betriebskosten',
  FEATURES_MCP_SERVER: '/funktionen/mcp-server',
  FEATURES_API: '/funktionen/api',
  // Legal & Resources
  DOCUMENTATION: '/hilfe/dokumentation',
  PRIVACY: '/datenschutz',
  TERMS: '/agb',
  IMPRESSUM: '/impressum',
} as const;

export const EXTERNAL_LINKS = {
  DOCUMENTATION: 'https://docs.mietevo.de/',
} as const;

// MCP Worker URL
export const MIETEVO_MCP_URL = process.env.NEXT_PUBLIC_MIETEVO_MCP_URL || 'https://mcp.mietevo.de';

// Known OAuth Client IDs for first-party clients (display branding overrides)
export const OAUTH_CLIENT_IDS = {
  MIETEVO: '4df23a6c-c2d9-43b8-aba8-a2a4f3681892',
  MIETEVO_PUBLIC_MCP: 'b7fee65f-13af-4c19-b749-85fad88253fd',
} as const;

// Supabase API paths
export const SUPABASE_API_PATHS = {
  OAUTH_AUTHORIZE: '/auth/v1/oauth/authorize',
} as const;

// Document URLs
export const EXAMPLE_BILL_PDF_URL = 'https://ocubnwzybybcbrhsnqqs.supabase.co/storage/v1/object/public/pwa-images/Beispielabrechnung.pdf';

// Demo calendar URL
export const DEMO_CALENDAR_URL = 'https://calendar.notion.so/meet/felix-b0111/demo-anfordern';

// Countries for billing address
export const BILLING_COUNTRIES = {
  // DACH countries (prioritized)
  dach: [
    { value: 'DE', label: 'Deutschland' },
    { value: 'AT', label: 'Österreich' },
    { value: 'CH', label: 'Schweiz' },
  ],
  // Rest of Europe
  europe: [
    { value: 'AL', label: 'Albanien' },
    { value: 'AD', label: 'Andorra' },
    { value: 'BE', label: 'Belgien' },
    { value: 'BA', label: 'Bosnien und Herzegowina' },
    { value: 'BG', label: 'Bulgarien' },
    { value: 'HR', label: 'Kroatien' },
    { value: 'CY', label: 'Zypern' },
    { value: 'CZ', label: 'Tschechien' },
    { value: 'DK', label: 'Dänemark' },
    { value: 'EE', label: 'Estland' },
    { value: 'FI', label: 'Finnland' },
    { value: 'FR', label: 'Frankreich' },
    { value: 'GR', label: 'Griechenland' },
    { value: 'GB', label: 'Großbritannien' },
    { value: 'HU', label: 'Ungarn' },
    { value: 'IS', label: 'Island' },
    { value: 'IE', label: 'Irland' },
    { value: 'IT', label: 'Italien' },
    { value: 'XK', label: 'Kosovo' },
    { value: 'LV', label: 'Lettland' },
    { value: 'LI', label: 'Liechtenstein' },
    { value: 'LT', label: 'Litauen' },
    { value: 'LU', label: 'Luxemburg' },
    { value: 'MT', label: 'Malta' },
    { value: 'MD', label: 'Moldawien' },
    { value: 'MC', label: 'Monaco' },
    { value: 'ME', label: 'Montenegro' },
    { value: 'NL', label: 'Niederlande' },
    { value: 'MK', label: 'Nordmazedonien' },
    { value: 'NO', label: 'Norwegen' },
    { value: 'PL', label: 'Polen' },
    { value: 'PT', label: 'Portugal' },
    { value: 'RO', label: 'Rumänien' },
    { value: 'SM', label: 'San Marino' },
    { value: 'SE', label: 'Schweden' },
    { value: 'RS', label: 'Serbien' },
    { value: 'SK', label: 'Slowakei' },
    { value: 'SI', label: 'Slowenien' },
    { value: 'ES', label: 'Spanien' },
    { value: 'TR', label: 'Türkei' },
    { value: 'UA', label: 'Ukraine' },
    { value: 'VA', label: 'Vatikanstadt' },
  ],
  // Major non-European countries
  other: [
    { value: 'US', label: 'Vereinigte Staaten' },
    { value: 'CA', label: 'Kanada' },
    { value: 'AU', label: 'Australien' },
    { value: 'NZ', label: 'Neuseeland' },
    { value: 'JP', label: 'Japan' },
    { value: 'CN', label: 'China' },
    { value: 'IN', label: 'Indien' },
    { value: 'BR', label: 'Brasilien' },
  ],
} as const;
