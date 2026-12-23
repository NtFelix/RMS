// Gemeinsame Quelle fuer die Basis-Sicherheits-Header.
// Wird von proxy.ts (App-Routen, zusammen mit der CSP) und von next.config.mjs `headers()`
// (alle uebrigen Routen: oeffentliche Seiten, /api/*, statische Dateien) verwendet.
// CommonJS wie lib/posthog-proxy.js, damit sowohl die ESM-Next-Config als auch TypeScript sie laden koennen.

/**
 * Basis-Header, die auf jeder Antwort liegen sollen.
 * Auf Proxy-Routen setzt proxy.ts exakt diese Werte erneut (Next ueberschreibt, dupliziert nicht).
 * HSTS bewusst ohne `preload`: Preload-Listen lassen sich praktisch nicht zurueckdrehen.
 */
const SECURITY_HEADERS = [
  { key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), interest-cohort=()' },
];

/** Alle Pfade inkl. `/`, `/api/*`, `/_next/*` und Dateien aus `public/`. */
const SECURITY_HEADERS_SOURCE = '/:path*';

/** Noindex fuer Nicht-Produktiv-Umgebungen; Pfad-Ausschluesse wie bisher unveraendert. */
const ROBOTS_NOINDEX_SOURCE = '/((?!api/|_next/|favicon.ico|robots.txt).*)';
const ROBOTS_NOINDEX_VALUE = 'noindex, nofollow, noarchive';

/**
 * Ergebnis fuer `headers()` in next.config.mjs.
 * Die Sicherheits-Header gelten immer, X-Robots-Tag nur bei deaktivierter Indexierung.
 * @param {{ robotsIndexingEnabled: boolean }} options
 */
function buildNextHeaders({ robotsIndexingEnabled }) {
  const rules = [
    {
      source: SECURITY_HEADERS_SOURCE,
      headers: SECURITY_HEADERS.map((header) => ({ ...header })),
    },
  ];

  if (!robotsIndexingEnabled) {
    rules.push({
      // Apply noindex to all routes except internal assets and common static files
      source: ROBOTS_NOINDEX_SOURCE,
      headers: [{ key: 'X-Robots-Tag', value: ROBOTS_NOINDEX_VALUE }],
    });
  }

  return rules;
}

module.exports = {
  SECURITY_HEADERS,
  SECURITY_HEADERS_SOURCE,
  ROBOTS_NOINDEX_SOURCE,
  ROBOTS_NOINDEX_VALUE,
  buildNextHeaders,
};
