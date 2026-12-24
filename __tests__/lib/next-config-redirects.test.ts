/**
 * @jest-environment node
 */
import { execFileSync } from 'node:child_process'
import path from 'node:path'

interface NextRedirect {
    source: string
    destination: string
    permanent: boolean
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
