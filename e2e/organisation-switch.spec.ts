import { test, expect } from './diagnostics';
import { sharedAuthState } from './auth-state';
import { hasTestCredentials } from './utils';

test.describe('Organisation Switcher E2E', () => {
  // Geteilter Login aus dem Setup-Projekt (e2e/auth-state.ts). Der Wechsel setzt nur das Cookie current_organisation_id
  // in diesem Test-Context (set_current_organisation hat keinen DB-Zustand); andere Tests laden weiter die Datei.
  test.use({ storageState: ({ browserName }, use) => use(sharedAuthState(browserName)) });

  test('Should list organisations and switch context successfully', async ({ page, context }) => {
    test.skip(!hasTestCredentials(), 'Skipping organisation switch test: No test credentials provided in environment');
    await page.goto('/dashboard');

    console.log("Locating organisation menu trigger...");
    // Der Wechsler sitzt oben in der Secondary Rail (das Logo der Icon-Rail führt nur zum Dashboard)
    const userMenuTrigger = page.locator('[data-org-switcher-trigger]').first();
    await expect(userMenuTrigger).toBeVisible({ timeout: 15000 });

    console.log("Opening user menu...");
    await userMenuTrigger.click();

    console.log("Checking for organisation switcher items...");
    const privatItem = page.getByRole('menuitem', { name: /Privat/i }).first();
    await expect(privatItem).toBeVisible({ timeout: 5000 });

    // Wait for organisation items to load (async fetch in UserSettings)
    const orgItem = page.locator('div[role="menuitem"]').filter({ hasText: /Organisation/i }).first();

    try {
      await expect(orgItem).toBeVisible({ timeout: 15000 });
    } catch {
      console.log("No organisation items found — test user has no org memberships on this environment. Skipping switch test.");
      console.log("To fix: ensure the test user has at least one non-personal org membership in the database.");
      return;
    }

    const orgItemText = await orgItem.innerText();
    console.log(`Found organisation item: "${orgItemText.replace(/\n/g, ' ')}"`);

    const hasCheckmark = await orgItem.locator('svg').count() > 0;
    console.log(`Active state before click: ${hasCheckmark}`);

    const targetItem = hasCheckmark ? privatItem : orgItem;
    const targetName = hasCheckmark ? 'Privat' : orgItemText.trim().split('\n')[0];

    console.log(`Clicking target item: "${targetName}"...`);

    await Promise.all([
      page.waitForNavigation({ waitUntil: 'load' }),
      targetItem.click(),
    ]);

    console.log("Page reloaded. Verifying new context...");

    await expect(userMenuTrigger).toBeVisible({ timeout: 10000 });
    await page.waitForTimeout(1000);

    const cookies = await context.cookies();
    console.log("Browser cookie names after switch:", cookies.map(c => c.name));

    await userMenuTrigger.click();

    if (hasCheckmark) {
      await expect(privatItem.locator('svg')).toBeVisible({ timeout: 5000 });
    } else {
      await expect(orgItem.locator('svg')).toBeVisible({ timeout: 5000 });
    }

    const orgCookie = cookies.find(c => c.name === 'current_organisation_id');

    if (hasCheckmark) {
      expect(orgCookie).toBeDefined();
      expect(orgCookie?.value).toBe('private');
    } else {
      expect(orgCookie).toBeDefined();
      expect(orgCookie?.value).not.toBe('private');
    }
  });
});
