import type { Locator, Page } from '@playwright/test';
import { test, expect } from './diagnostics';
import { instant } from '@next/playwright';
import { hasTestCredentials } from './utils';
import { sharedAuthState } from './auth-state';

/**
 * Instant-navigation regression tests for the authenticated dashboard list routes (Cache Components).
 * Inside `instant()` only the prefetched shell is available, so each route must show its own loading skeleton
 * (not the page content, and not another route's skeleton) right after the click.
 *
 * Needs a build with the testing API and test credentials, see e2e/instant-navigation.spec.ts:
 *
 *   EXPOSE_TESTING_API=1 npm run build && npm run start
 *   EXPOSE_TESTING_API=1 npx playwright test e2e/instant-navigation-dashboard.spec.ts --project=chromium
 *
 * `instant()` relies on the Cookie Store API, which only Chromium ships, so the other browsers are skipped.
 */
test.skip(process.env.EXPOSE_TESTING_API !== '1', 'needs a build with EXPOSE_TESTING_API=1');

// `daten`: ein Element, das erst mit den Daten der Seite erscheint. Bei /haeuser und /wohnungen taugt die Kennzahl
// dafür nicht: ihre Beschriftung gehört zum gemeinsamen Rahmen (Layout "(objekte)") und steht absichtlich sofort da,
// nur die Zahl streamt nach. Die Filter meldet dagegen erst die geladene Seite an die Rail.
const ROUTES: { path: string; skeleton: string; daten: (page: Page) => Locator }[] = [
  { path: '/mieter', skeleton: 'Mieter werden geladen', daten: (page) => page.getByText('Mieter gesamt') },
  { path: '/haeuser', skeleton: 'Häuser werden geladen', daten: (page) => page.getByTestId('filter-all') },
  { path: '/wohnungen', skeleton: 'Wohnungen werden geladen', daten: (page) => page.getByTestId('filter-all') },
];

test.describe('Instant navigation: dashboard list routes', { tag: '@instant' }, () => {
  // Geteilter Login aus dem Setup-Projekt statt eigenem login() (e2e/auth-state.ts)
  test.use({ storageState: ({ browserName }, use) => use(sharedAuthState(browserName)) });

  test.beforeEach(({ browserName }) => {
    test.skip(browserName !== 'chromium', 'instant() needs the Cookie Store API (Chromium only)');
    test.skip(!hasTestCredentials(), 'No test credentials provided in environment');
  });

  for (const { path, skeleton, daten } of ROUTES) {
    test(`sidebar navigation to ${path} shows its own skeleton before any data`, async ({ page, baseURL }) => {
      await page.goto('/dashboard');
      await instant(
        page,
        async () => {
          await page.locator(`a[href="${path}"]:visible`).first().click();
          await page.waitForURL((url) => url.pathname === path);
          await expect(page.getByRole('status', { name: skeleton })).toBeVisible();
          await expect(daten(page)).toHaveCount(0);
        },
        { baseURL },
      );
      // Gegenprobe: mit den Daten erscheint das Element, sonst wäre "nicht da" oben ohne Aussage
      await expect(daten(page).first()).toBeAttached({ timeout: 20000 });
    });
  }
});
