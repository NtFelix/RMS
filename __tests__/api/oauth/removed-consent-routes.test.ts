/**
 * @jest-environment node
 */

import { existsSync, readdirSync, readFileSync } from 'fs';
import { join, sep } from 'path';

const APP_ROOT = join(process.cwd(), 'app');
const OAUTH_API_DIR = join(APP_ROOT, 'api', 'oauth');

const REMOVED_CONSENT_ROUTES = [
    { route: '/api/oauth/approve', file: join(OAUTH_API_DIR, 'approve', 'route.ts') },
    { route: '/api/oauth/approve', file: join(OAUTH_API_DIR, 'approve', 'route.tsx') },
    { route: '/api/oauth/approve', file: join(OAUTH_API_DIR, 'approve', 'route.js') },
    { route: '/api/oauth/approve', file: join(OAUTH_API_DIR, 'approve', 'route.jsx') },
    { route: '/api/oauth/decision', file: join(OAUTH_API_DIR, 'decision', 'route.ts') },
    { route: '/api/oauth/decision', file: join(OAUTH_API_DIR, 'decision', 'route.tsx') },
    { route: '/api/oauth/decision', file: join(OAUTH_API_DIR, 'decision', 'route.js') },
    { route: '/api/oauth/decision', file: join(OAUTH_API_DIR, 'decision', 'route.jsx') },
] as const;

const ROUTE_FILE_PATTERN = /(?:^|[\\/])route\.(ts|tsx|js|jsx)$/;

function collectRouteFiles(): string[] {
    if (!existsSync(OAUTH_API_DIR)) return [];
    return readdirSync(OAUTH_API_DIR, { recursive: true, encoding: 'utf8' })
        .filter((relativePath) => ROUTE_FILE_PATTERN.test(relativePath))
        .map((relativePath) => `${OAUTH_API_DIR}${sep}${relativePath}`);
}

describe('Removed OAuth consent API route handlers', () => {
    it.each(REMOVED_CONSENT_ROUTES)(
        'does not expose $route handler ($file)',
        ({ file }) => {
            expect(existsSync(file)).toBe(false);
        }
    );

    it('does not invoke submitDecisionAction from any /api/oauth/* route handler', () => {
        const routeFiles = collectRouteFiles();
        expect(routeFiles.length).toBeGreaterThan(0);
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
