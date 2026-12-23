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

  test.describe('auf dem Handy', () => {
    test.use({ viewport: { width: 375, height: 812 } });

    test('Inhalt hat Platz, scrollt nicht seitlich und das Menü wechselt die Seite', async ({ page }) => {
      const menu = page.getByRole('navigation', { name: 'Einstellungen', exact: true });
      // Der Inhalt ist das Element direkt nach der Navigation (SettingsLayoutClient)
      const content = menu.locator('xpath=following-sibling::*[1]');
      const expectContentFits = async (heading: string) => {
        await expect(content.getByRole('heading', { name: heading, exact: true })).toBeVisible();
        // Vorher blieben neben der festen Seitenleiste nur 5 px
        expect(await content.evaluate((el) => el.clientWidth)).toBeGreaterThan(250);
        await expect.poll(() => content.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
      };

      await page.goto('/einstellungen/profil', { waitUntil: 'domcontentloaded' });
      await expectContentFits('Persönliche Informationen');
      await expect(menu.getByRole('link', { name: 'Darstellung' })).toBeHidden();

      // toPass: Vor der Hydrierung hat der Klick noch keine Wirkung
      await expect(async () => {
        await menu.getByRole('button', { name: 'Profil', expanded: false }).click({ timeout: 1000 });
        await expect(menu.getByRole('link', { name: 'Darstellung' })).toBeVisible({ timeout: 1000 });
      }).toPass();
      // Unter 16 px Schriftgröße zoomt Safari auf dem iPhone beim Antippen in die Seite
      await expect(menu.getByRole('textbox')).toHaveCSS('font-size', '16px');
      expect((await menu.getByRole('link', { name: 'Darstellung' }).boundingBox())?.height).toBeGreaterThanOrEqual(44);
      await menu.getByRole('link', { name: 'Darstellung' }).click();

      await expect(page).toHaveURL(/\/einstellungen\/darstellung/);
      await expect(menu.getByRole('button', { name: 'Darstellung', expanded: false })).toBeVisible();
      await expectContentFits('Darstellung');

      // Der Schalter ist 24 px hoch, reagiert aber auch knapp daneben
      const guide = content.getByRole('switch', { name: 'Anleitung auf Betriebskosten-Seite anzeigen' });
      const before = await guide.getAttribute('aria-checked');
      await guide.scrollIntoViewIfNeeded();
      const box = (await guide.boundingBox())!;
      await page.mouse.click(box.x + box.width / 2, box.y + box.height + 8);
      await expect(guide).not.toHaveAttribute('aria-checked', before!);

      // Nebeneinander wären die Optionen auf dem Handy zu schmal
      const [expanded, collapsed] = await Promise.all(
        ['Ausgeklappt', 'Eingeklappt'].map((label) => content.getByRole('button').filter({ hasText: label }).boundingBox()),
      );
      // Halbe Höhe als Grenze: Die Karte unter dem Mauszeiger ist leicht vergrößert
      expect(collapsed!.y).toBeGreaterThan(expanded!.y + expanded!.height / 2);
    });
  });
});
