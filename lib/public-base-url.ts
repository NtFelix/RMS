import { BASE_URL } from '@/lib/constants'

/**
 * Oeffentliche Basis-URL der App (Origin ohne Pfad), z. B. `https://mietevo.de`.
 *
 * Warum nicht `request.nextUrl.origin` / `new URL(request.url).origin`?
 * In Produktion laeuft der Container hinter Cloudflare und lauscht auf `0.0.0.0:8080`. Dort liefert der
 * Request-Origin die interne Bind-Adresse (`https://0.0.0.0:8080`), nicht die oeffentliche Adresse. Redirects
 * und OAuth-`redirect_uri`s duerfen deshalb nicht daraus gebildet werden.
 *
 * Reihenfolge:
 * 1. `NEXT_PUBLIC_BASE_URL` (gueltige http(s)-URL), immer vor allem anderen. Fuer OAuth muss die `redirect_uri`
 *    exakt der beim Anbieter registrierten URI entsprechen und darf nicht vom Host-Header abhaengen.
 * 2. Nur bei `NODE_ENV=development` und ohne konfigurierte Variable: Origin der Anfrage (lokale Entwicklung,
 *    beliebiger Port).
 * 3. Sonst die Standard-Basis-URL aus `BASE_URL` (`https://mietevo.de`).
 */
export function getPublicBaseUrl(request?: { url: string }): string {
  const configured = parseHttpOrigin(process.env.NEXT_PUBLIC_BASE_URL)
  if (configured) return configured

  if (process.env.NODE_ENV === 'development' && request) {
    const fromRequest = parseHttpOrigin(request.url)
    if (fromRequest) return fromRequest
  }

  return parseHttpOrigin(BASE_URL) ?? 'https://mietevo.de'
}

/** Baut eine absolute URL auf der oeffentlichen Basis-URL. `path` darf Query-Teile enthalten. */
export function buildPublicUrl(path: string, request?: { url: string }): URL {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`
  return new URL(normalizedPath, getPublicBaseUrl(request))
}

function parseHttpOrigin(value: string | undefined): string | null {
  const trimmed = value?.trim()
  if (!trimmed) return null
  try {
    const parsed = new URL(trimmed)
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null
    return parsed.origin
  } catch {
    return null
  }
}
