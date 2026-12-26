/**
 * @jest-environment node
 */
import { execFileSync } from 'node:child_process'
import path from 'node:path'

interface NextRedirectHas {
    type: 'header' | 'cookie' | 'host' | 'query'
    key?: string
    value?: string
}

interface NextRedirect {
    source: string
    destination: string
    permanent: boolean
    has?: NextRedirectHas[]
    missing?: NextRedirectHas[]
}

function loadRedirects(): NextRedirect[] {
    const configPath = path.resolve(process.cwd(), 'next.config.mjs')
    const script = `
        import config from ${JSON.stringify(configPath)};
        const resolved = typeof config === 'function'
            ? await config('phase-production-build', {})
            : config;
        const redirects = typeof resolved?.redirects === 'function'
            ? await resolved.redirects()
            : [];
        console.log(JSON.stringify(redirects));
    `
    const output = execFileSync('node', ['--input-type=module', '-e', script], {
        cwd: process.cwd(),
        encoding: 'utf8',
    })
    return JSON.parse(output.trim()) as NextRedirect[]
}

describe('next.config.mjs redirects', () => {
    it('permanently redirects legacy /hilfe/dokumentation paths to docs.mietevo.de', () => {
        const redirects = loadRedirects()

        expect(redirects).toEqual(
            expect.arrayContaining([
                {
                    source: '/hilfe/dokumentation',
                    destination: 'https://docs.mietevo.de/',
                    permanent: true,
                },
                {
                    source: '/hilfe/dokumentation/:path*',
                    destination: 'https://docs.mietevo.de/',
                    permanent: true,
                },
            ])
        )
    })

    it('permanently redirects /home to /', () => {
        const redirects = loadRedirects()

        expect(redirects).toEqual(
            expect.arrayContaining([
                {
                    source: '/home',
                    destination: '/',
                    permanent: true,
                },
            ])
        )
    })

    it('permanently redirects www.mietevo.de to https://mietevo.de', () => {
        const redirects = loadRedirects()

        expect(redirects).toEqual(
            expect.arrayContaining([
                {
                    source: '/:path*',
                    has: [
                        {
                            type: 'host',
                            value: 'www.mietevo.de',
                        },
                    ],
                    destination: 'https://mietevo.de/:path*',
                    permanent: true,
                },
            ])
        )
    })

    it('redirects www.mietevo.de/home directly to https://mietevo.de/ in a single hop without loops', () => {
        const redirects = loadRedirects()

        const wwwHomeIndex = redirects.findIndex(
            (rule) =>
                rule.source === '/home' &&
                rule.destination === 'https://mietevo.de/' &&
                rule.permanent === true &&
                rule.has?.some((condition) => condition.type === 'host' && condition.value === 'www.mietevo.de')
        )
        const wwwCatchAllIndex = redirects.findIndex(
            (rule) =>
                rule.source === '/:path*' &&
                rule.destination === 'https://mietevo.de/:path*' &&
                rule.permanent === true &&
                rule.has?.some((condition) => condition.type === 'host' && condition.value === 'www.mietevo.de')
        )
        const homeIndex = redirects.findIndex(
            (rule) =>
                rule.source === '/home' &&
                rule.destination === '/' &&
                rule.permanent === true &&
                !rule.has
        )

        expect(wwwHomeIndex).toBeGreaterThanOrEqual(0)
        expect(wwwCatchAllIndex).toBeGreaterThanOrEqual(0)
        expect(homeIndex).toBeGreaterThanOrEqual(0)
        expect(wwwHomeIndex).toBeLessThan(wwwCatchAllIndex)
        expect(wwwHomeIndex).toBeLessThan(homeIndex)
        expect(wwwCatchAllIndex).toBeLessThan(homeIndex)

        for (const rule of redirects) {
            expect(rule.destination).not.toContain('www.mietevo.de')
        }
    })

    it('uses only HTTPS destinations for external redirects', () => {
        const redirects = loadRedirects()

        const external = redirects.filter((rule) => !rule.destination.startsWith('/'))

        // Ohne diese Prüfung wäre der Test auch bei einer leeren Redirect-Liste grün
        expect(external.length).toBeGreaterThan(0)
        for (const rule of external) {
            expect(rule.destination).toMatch(/^https:\/\//)
        }
    })
})
