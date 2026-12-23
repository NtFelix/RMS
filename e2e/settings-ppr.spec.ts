import { test, expect } from './diagnostics';
import { hasTestCredentials } from './utils';
import { sharedAuthState } from './auth-state';

test.describe('Settings Pages PPR & Navigation', () => {
  // Geteilter Login aus dem Setup-Projekt statt eigenem login() (e2e/auth-state.ts)
  test.use({ storageState: ({ browserName }, use) => use(sharedAuthState(browserName)) });

  // Kein Skip mehr bei Login-Fehlern: scheitert der Login im Setup, laufen diese Tests gar nicht und das Setup schlägt fehl
  test.beforeEach(() => {
    test.skip(!hasTestCredentials(), 'Skipping settings PPR test: No test credentials provided in environment');
  });

  test('Settings pages render sidebar layout shell correctly', async ({ page }) => {
    await page.goto('/einstellungen/profil', { waitUntil: 'domcontentloaded' });
    
    // Verify sidebar navigation elements are rendered immediately
    const sidebar = page.locator('nav').first();
    await expect(sidebar).toBeVisible({ timeout: 10000 });
    await expect(page.getByRole('link', { name: /Profil/i })).toBeVisible();
    await expect(page.getByRole('link', { name: /Sicherheit/i })).toBeVisible();
    await expect(page.getByRole('link', { name: /Abo/i })).toBeVisible();
    await expect(page.getByRole('link', { name: /Darstellung/i })).toBeVisible();
  });

  test('Navigation between settings sub-pages maintains sidebar shell', async ({ page }) => {
    await page.goto('/einstellungen/profil', { waitUntil: 'domcontentloaded' });
    
    // Navigate to Abo page
    const aboLink = page.getByRole('link', { name: /Abo/i });
    await aboLink.click();
    await expect(page).toHaveURL(/\/einstellungen\/abo/);

    // Navigate to Darstellung page
    const darstellungLink = page.getByRole('link', { name: /Darstellung/i });
    await darstellungLink.click();
    await expect(page).toHaveURL(/\/einstellungen\/darstellung/);
  });

  test('Direct access to sub-routes renders correct section', async ({ page }) => {
    await page.goto('/einstellungen/sicherheit', { waitUntil: 'domcontentloaded' });
    await expect(page).toHaveURL(/\/einstellungen\/sicherheit/);
    await expect(page.locator('nav').first()).toBeVisible();
  });

});
