import { test, expect } from './diagnostics';
import { login, hasTestCredentials, acceptCookieConsent, limitLogoutToCurrentSession } from './utils';
import { anonymousStorageState } from './auth-state';

test.describe('Authentication Flows', () => {
  // Bewusst ohne den geteilten Login (e2e/auth-state.ts): diese Specs testen den Login selbst, und der Logout
  // widerriefe sonst die Session, die alle anderen Tests des Browser-Projekts aus der Datei laden.
  test.use({ storageState: ({ baseURL }, use) => use(anonymousStorageState(baseURL!)) });

  test('Login page should render correctly', async ({ page }) => {
    await page.goto('/auth/login', { waitUntil: 'domcontentloaded' });
    // Wait for animation/loading
    await expect(page.getByRole('heading', { name: /ANMELDEN/i })).toBeVisible({ timeout: 10000 });

    // Check inputs by ID as fallback or direct label, scoped to the form
    const form = page.locator('form').first();
    await expect(form.locator('#email').first()).toBeVisible();
    await expect(form.locator('#password').first()).toBeVisible();
    await expect(page.getByRole('button', { name: /anmelden/i }).first()).toBeVisible();
  });

  test('Registration page should render correctly', async ({ page }) => {
    await page.goto('/auth/register', { waitUntil: 'domcontentloaded' });
    // Wait for potential animation/loading
    await expect(page.getByRole('heading', { name: /REGISTRIEREN/i })).toBeVisible({ timeout: 10000 });

    const form = page.locator('form').first();
    await expect(form.locator('#email').first()).toBeVisible();
    await expect(form.locator('#password').first()).toBeVisible();
    // Register button text might vary
    await expect(page.getByRole('button', { name: /registrieren|konto erstellen|kostenlos starten/i }).first()).toBeVisible();
  });

  // Conditional test: Only runs if credentials are provided
  test('Should be able to log in with valid credentials', { tag: '@smoke' }, async ({ page }) => {
    test.skip(!hasTestCredentials(), 'Skipping login test: No credentials provided in environment variables');

    await login(page);
    await acceptCookieConsent(page);
    // Wait for the page content to stabilize (React hydration)
    // We can just rely on the next assertion to wait for the element


    // Verify we are on the dashboard
    // Check for common dashboard elements using more specific locators
    await expect(page.locator('#sidebar-nav-dashboard, a[href="/dashboard"]').filter({ visible: true }).first()).toBeVisible({ timeout: 10000 });
    await expect(page.locator('#sidebar-nav-haeuser, a[href="/haeuser"]').filter({ visible: true }).first()).toBeVisible({ timeout: 10000 });
  });

  test('Should be able to log out', async ({ page }) => {
    test.skip(!hasTestCredentials(), 'Skipping logout test: No credentials provided');

    // Verhindert, dass der Logout die Sessions der parallelen Jobs auf demselben Testaccount beendet
    const logoutRewrites = await limitLogoutToCurrentSession(page);
    await login(page);
    await acceptCookieConsent(page);
    // Wait for the page content to stabilize (React hydration)
    // We can just rely on the next assertion to wait for the element


    // Try to find logout button.
    // It is in a sidebar user menu (UserSettings component).

    // The UserSettings component has aria-label="User menu" on the trigger div
    // CustomDropdown wraps it and adds data-dropdown-trigger
    const userMenuTrigger = page.locator('[aria-label="User menu"], [data-dropdown-trigger]').first();

    await expect(userMenuTrigger).toBeVisible({ timeout: 15000 });
    await expect(userMenuTrigger).toBeEnabled();
    await userMenuTrigger.click({ force: true });
    // Wait for dropdown animation
    // But checking for visibility is better practice than fixed timeout


    // Now look for logout button in the dropdown
    // Radix UI DropdownMenu uses role="menuitem"
    const logoutBtn = page.getByRole('menuitem', { name: /abmelden|logout/i }).first();
    const logoutBtnAlt = page.locator('div[role="menuitem"]').filter({ hasText: /abmelden|logout/i }).first();

    if (await logoutBtn.isVisible({ timeout: 5000 }).catch(() => false)) {
      await logoutBtn.click();
    } else if (await logoutBtnAlt.isVisible({ timeout: 5000 }).catch(() => false)) {
      await logoutBtnAlt.click();
    } else {
      await page.screenshot({ path: 'logout-failure.png' });
      // Fallback: try clicking anything with logout text
      try {
        await page.getByText(/abmelden|logout/i).last().click({ timeout: 10000 });
      } catch (e) {
        // Fallback failed too
      }
    }

    // After logout, should be redirected to login or home
    // UserSettings uses window.location.href = '/'
    // We check for URL containing /auth/login (with optional query params) or just / (root)
    await expect(page).toHaveURL(/(\/auth\/login(\?.*)?$)|(\/$)/, { timeout: 15000 });

    // Sonst hat der Logout womöglich alle Sessions des Testaccounts widerrufen (siehe limitLogoutToCurrentSession)
    expect(logoutRewrites(), 'Logout lief nicht als Browser-Request an /auth/v1/logout; scope=local wurde nicht erzwungen').toBeGreaterThan(0);
  });
});
