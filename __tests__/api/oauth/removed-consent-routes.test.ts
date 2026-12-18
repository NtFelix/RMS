/**
 * @jest-environment node
 */

import { existsSync, readdirSync, readFileSync } from 'fs';
import { join } from 'path';

const APP_ROOT = join(process.cwd(), 'app');
const OAUTH_API_DIR = join(APP_ROOT, 'api', 'oauth');

function collectRouteFiles(dir: string): string[] {
    if (!existsSync(dir)) return [];
    const results: string[] = [];
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const fullPath = join(dir, entry.name);
        if (entry.isDirectory()) {
            results.push(...collectRouteFiles(fullPath));
        } else if (/^route\.(ts|tsx|js|jsx)$/.test(entry.name)) {
            results.push(fullPath);
        }
    }
    return results;
}

describe('Removed OAuth consent API route handlers', () => {
    it.each(['approve', 'decision'])(
        'does not expose /api/oauth/%s route handler',
        (segment) => {
            const segmentDir = join(OAUTH_API_DIR, segment);
            for (const ext of ['ts', 'tsx', 'js', 'jsx']) {
                expect(existsSync(join(segmentDir, `route.${ext}`))).toBe(false);
            }
        }
    );

    it('does not invoke submitDecisionAction from any /api/oauth/* route handler', () => {
        const routeFiles = collectRouteFiles(OAUTH_API_DIR);
        for (const filePath of routeFiles) {
            const source = readFileSync(filePath, 'utf8');
            expect(source).not.toMatch(/submitDecisionAction/);
        }
    });

    it('keeps OAuth consent submission on the ConsentUI Server Action path', () => {
        const consentUiPath = join(APP_ROOT, 'oauth', 'consent', 'ConsentUI.tsx');
        const source = readFileSync(consentUiPath, 'utf8');
        expect(source).toMatch(/submitDecisionAction/);
        expect(source).not.toMatch(/\/api\/oauth\/(approve|decision)/);
    });
});
