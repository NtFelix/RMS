import fs from 'fs';
import path from 'path';
import type { BrowserContext, Page } from '@playwright/test';
// diagnostics-Fixture: gibt bei einem gescheiterten Login Konsolenfehler, HTTP-Fehler und Navigationen aus
import { test as setup } from './diagnostics';
import { login, hasTestCredentials, TEST_EMAIL, TEST_PASSWORD, VISUAL_TEST_EMAIL, VISUAL_TEST_PASSWORD } from './utils';
import { authStatePath, type AuthAccount } from './auth-state';

/**
 * Meldet den Testaccount pro Browser-Projekt genau einmal an und speichert den storageState für alle Specs,
 * die einen eingeloggten Nutzer brauchen (siehe e2e/auth-state.ts). Vorher hat fast jede Spec selbst login()
 * aufgerufen; bei 3 Browsern, Retries und mehreren parallelen PRs liefen Supabase Auth die Token-Anfragen voll.
 *
 * Schlägt dieses Setup fehl, laufen die Tests des Browser-Projekts nicht (Playwright-Projektabhängigkeit).
 */
setup('authenticate shared test account', async ({ page, browserName }) => {
  await authenticate(page, browserName, 'test', TEST_EMAIL, TEST_PASSWORD);
});

/**
 * Nur für playwright/visual.spec.ts, wenn VISUAL_TEST_EMAIL ein eigener Account ist (Visual-Review-Job setzt nur die
 * VISUAL_*-Secrets). Ist es derselbe Account wie TEST_EMAIL, nutzt der Visual-Test dessen Zustand mit.
 * Grep-Filter wie --grep @visual wirken nicht auf Abhängigkeiten, daher laufen immer beide Setup-Tests.
 */
setup('authenticate visual review account', async ({ page, browserName }) => {
  const sameAccount = hasTestCredentials() && VISUAL_TEST_EMAIL === TEST_EMAIL && VISUAL_TEST_PASSWORD === TEST_PASSWORD;
  await authenticate(page, browserName, 'visual', VISUAL_TEST_EMAIL, VISUAL_TEST_PASSWORD, sameAccount);
});

async function authenticate(
  page: Page,
  browserName: string,
  account: AuthAccount,
  email: string | undefined,
  password: string | undefined,
  reuseTestAccount = false
) {
  const file = authStatePath(browserName, account);
  // Kein veralteter Zustand aus einem früheren lokalen Lauf, falls Login oder Zugangsdaten fehlen
  fs.rmSync(file, { force: true });

  setup.skip(!hasTestCredentials(email, password), 'No credentials provided; specs needing a login skip themselves');
  setup.skip(reuseTestAccount, 'Same account as TEST_EMAIL; its state is reused');

  await login(page, email, password);

  fs.mkdirSync(path.dirname(file), { recursive: true });
  await page.context().storageState({ path: file });

  console.log(`[auth.setup] ${browserName}/${account}: ${await describeSession(page.context())}`);
}

/**
 * Restlaufzeit des Access-Tokens, ohne Token-Werte auszugeben. Alle Tests teilen sich Access- und Refresh-Token;
 * läuft der Access-Token während des Laufs ab, frischen mehrere Contexts parallel mit demselben Refresh-Token auf.
 * Die Zeile zeigt im CI-Log, ob die Laufzeit das Job-Timeout (30 min) abdeckt.
 */
async function describeSession(context: BrowserContext) {
  try {
    const chunks = (await context.cookies())
      .filter(c => /^sb-.+-auth-token(\.\d+)?$/.test(c.name))
      .sort((a, b) => Number(a.name.split('.').pop()) - Number(b.name.split('.').pop()));
    if (chunks.length === 0) return 'no session cookie found';
    const raw = chunks.map(c => c.value).join('');
    const json = raw.startsWith('base64-') ? Buffer.from(raw.slice(7), 'base64url').toString('utf8') : decodeURIComponent(raw);
    const expiresAt = Number(JSON.parse(json).expires_at);
    if (!expiresAt) return `${chunks.length} session cookie(s), expiry unknown`;
    const minutes = Math.round((expiresAt * 1000 - Date.now()) / 60000);
    return `${chunks.length} session cookie(s), access token valid for ~${minutes} min`;
  } catch {
    return 'session cookie present, expiry not readable';
  }
}
