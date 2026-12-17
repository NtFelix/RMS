import fs from 'fs';
import path from 'path';

/**
 * Geteilter Login-Zustand für die E2E-Tests.
 *
 * Das Setup-Projekt (e2e/auth.setup.ts) meldet sich pro Browser-Projekt einmal an und speichert den storageState
 * nach playwright/.auth/<browser>.json (gitignored, enthält Session-Tokens). Die App hält die Session über
 * @supabase/ssr ausschließlich in Cookies (sb-<ref>-auth-token, ggf. gechunkt); der storageState enthält sie damit
 * vollständig. Specs, die einen eingeloggten Nutzer brauchen, holen sich den Zustand per
 *
 *   test.use({ storageState: ({ browserName }, use) => use(sharedAuthState(browserName)) });
 *
 * statt selbst login() aufzurufen. Jeder Test bekommt einen eigenen Context aus der Datei; Änderungen im Context
 * (z. B. Organisationswechsel-Cookie) wirken nicht auf andere Tests zurück.
 *
 * Nicht mit dem geteilten Zustand laufen dürfen Tests, die die Session beenden (Logout): /auth/v1/logout widerruft
 * die Session serverseitig und damit auch die aller Contexts, die denselben Zustand geladen haben.
 */
export type AuthAccount = 'test' | 'visual';

/**
 * 'test': TEST_EMAIL, für alle E2E-Specs. 'visual': VISUAL_TEST_EMAIL für playwright/visual.spec.ts; ist das derselbe
 * Account wie TEST_EMAIL (Default), meldet das Setup ihn nicht doppelt an und sharedAuthState() liefert den 'test'-Zustand.
 */
export const authStatePath = (browserName: string, account: AuthAccount = 'test') =>
  path.resolve(__dirname, '..', 'playwright', '.auth', `${browserName}${account === 'visual' ? '-visual' : ''}.json`);

/**
 * Pfad zum gespeicherten Zustand, oder undefined, wenn das Setup keinen geschrieben hat (keine Zugangsdaten,
 * Lauf mit --no-deps). Die Specs überspringen sich dann über hasTestCredentials().
 */
export const sharedAuthState = (browserName: string, account: AuthAccount = 'test') => {
  const candidates = account === 'visual' ? [authStatePath(browserName, 'visual'), authStatePath(browserName)] : [authStatePath(browserName)];
  return candidates.find(file => fs.existsSync(file));
};

/**
 * Anonymer Zustand: keine Cookies, Cookie-Banner abgewählt (Schlüssel: components/common/cookie-consent-banner.tsx).
 * Default für alle Specs (playwright.config.ts) und explizit für e2e/auth.spec.ts, das den Login selbst testet.
 */
export const anonymousStorageState = (baseURL: string) => ({
  cookies: [],
  origins: [{ origin: new URL(baseURL).origin, localStorage: [{ name: 'cookieConsent', value: 'necessary' }] }],
});
