/**
 * @jest-environment node
 */
import { buildPublicUrl, getPublicBaseUrl } from './public-base-url'

/**
 * Hinter Cloudflare lauscht der Container auf 0.0.0.0:8080; `request.url` enthaelt dort die interne Bind-Adresse.
 * Die oeffentliche Basis-URL darf davon nie abhaengen.
 */
const INTERNE_ANFRAGE = { url: 'https://0.0.0.0:8080/api/auth/outlook' }

const env = process.env as Record<string, string | undefined>
const urspruenglich = { base: env.NEXT_PUBLIC_BASE_URL, nodeEnv: env.NODE_ENV }

afterEach(() => {
  if (urspruenglich.base === undefined) delete env.NEXT_PUBLIC_BASE_URL
  else env.NEXT_PUBLIC_BASE_URL = urspruenglich.base
  env.NODE_ENV = urspruenglich.nodeEnv
})

describe('getPublicBaseUrl', () => {
  it('nutzt NEXT_PUBLIC_BASE_URL und ignoriert den Request-Origin', () => {
    env.NEXT_PUBLIC_BASE_URL = 'https://mietevo.example'
    env.NODE_ENV = 'production'
    expect(getPublicBaseUrl(INTERNE_ANFRAGE)).toBe('https://mietevo.example')
  })

  it('reduziert die konfigurierte URL auf den Origin (kein Pfad, kein Schraegstrich am Ende)', () => {
    env.NEXT_PUBLIC_BASE_URL = ' https://mietevo.example/app/ '
    expect(getPublicBaseUrl(INTERNE_ANFRAGE)).toBe('https://mietevo.example')
  })

  it('bevorzugt die konfigurierte URL auch in der Entwicklung', () => {
    env.NEXT_PUBLIC_BASE_URL = 'http://localhost:3000'
    env.NODE_ENV = 'development'
    expect(getPublicBaseUrl({ url: 'http://localhost:3456/x' })).toBe('http://localhost:3000')
  })

  it('faellt in der Entwicklung ohne Konfiguration auf den Request-Origin zurueck', () => {
    delete env.NEXT_PUBLIC_BASE_URL
    env.NODE_ENV = 'development'
    expect(getPublicBaseUrl({ url: 'http://localhost:3456/api/auth/outlook' })).toBe('http://localhost:3456')
  })

  it('nutzt ohne Konfiguration ausserhalb der Entwicklung nie den Request-Origin', () => {
    delete env.NEXT_PUBLIC_BASE_URL
    env.NODE_ENV = 'production'
    expect(getPublicBaseUrl(INTERNE_ANFRAGE)).not.toContain('0.0.0.0')
    expect(getPublicBaseUrl(INTERNE_ANFRAGE)).toBe('https://mietevo.de')
  })

  it.each(['', '   ', 'kein-url', 'javascript:alert(1)', 'ftp://example.com'])(
    'ignoriert den ungueltigen Wert %j und nutzt die Standard-URL',
    (wert) => {
      env.NEXT_PUBLIC_BASE_URL = wert
      env.NODE_ENV = 'production'
      expect(getPublicBaseUrl(INTERNE_ANFRAGE)).toBe('https://mietevo.de')
    }
  )

  it('funktioniert auch ohne Request', () => {
    delete env.NEXT_PUBLIC_BASE_URL
    env.NODE_ENV = 'development'
    expect(getPublicBaseUrl()).toBe('https://mietevo.de')
  })
})

describe('buildPublicUrl', () => {
  it('haengt den Pfad an die oeffentliche Basis-URL', () => {
    env.NEXT_PUBLIC_BASE_URL = 'https://mietevo.example'
    expect(buildPublicUrl('/auth/login', INTERNE_ANFRAGE).toString()).toBe('https://mietevo.example/auth/login')
  })

  it('ergaenzt einen fehlenden fuehrenden Schraegstrich und behaelt Query-Teile', () => {
    env.NEXT_PUBLIC_BASE_URL = 'https://mietevo.example'
    expect(buildPublicUrl('oauth/consent?error=x', INTERNE_ANFRAGE).toString()).toBe(
      'https://mietevo.example/oauth/consent?error=x'
    )
  })
})
