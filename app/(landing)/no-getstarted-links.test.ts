import fs from 'node:fs'
import path from 'node:path'

function collectSourceFiles(dir: string): string[] {
    const entries = fs.readdirSync(dir, { withFileTypes: true })
    const files: string[] = []
    for (const entry of entries) {
        const fullPath = path.join(dir, entry.name)
        if (entry.isDirectory()) {
            files.push(...collectSourceFiles(fullPath))
        } else if (/\.(ts|tsx)$/.test(entry.name) && !/\.test\.(ts|tsx)$/.test(entry.name)) {
            files.push(fullPath)
        }
    }
    return files
}

describe('Landing page internal links', () => {
    it('does not link to parameterized /?getStarted=true URLs under app/(landing)', () => {
        const landingDir = path.resolve(process.cwd(), 'app/(landing)')
        const files = collectSourceFiles(landingDir)
        const matches: string[] = []

        for (const file of files) {
            const content = fs.readFileSync(file, 'utf8')
            if (content.includes('/?getStarted=true')) {
                matches.push(path.relative(process.cwd(), file))
            }
        }

        expect(matches).toEqual([])
    })
})
