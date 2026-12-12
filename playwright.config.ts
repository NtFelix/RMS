import { defineConfig, devices } from '@playwright/test';

/**
 * Read environment variables from file.
 * https://github.com/motdotla/dotenv
 */
import dotenv from 'dotenv';
import path from 'path';
import { anonymousStorageState } from './e2e/auth-state';
dotenv.config({ path: path.resolve(__dirname, '.env.local') });

const baseURL = process.env.BASE_URL ?? 'http://localhost:3000';

/**
 * See https://playwright.dev/docs/test-configuration.
 */
export default defineConfig({
  testDir: '.',
  testMatch: ['e2e/**/*.spec.ts', 'playwright/**/*.spec.ts'],
  snapshotDir: './playwright/__snapshots__',
  /* Run tests in files in parallel */
  fullyParallel: true,
  /* Fail the build on CI if you accidentally left test.only in the source code. */
  forbidOnly: !!process.env.CI,
  /* Retry on CI only */
  retries: process.env.CI ? 2 : 0,
  /* Use 2 workers in CI to avoid overwhelming the server */
  workers: process.env.CI ? 2 : undefined,
  /* Reporter to use. See https://playwright.dev/docs/test-reporters
   * CI: list für das Log, github für Annotations, json für die Step-Summary (scripts/e2e-summary.mjs), html für das Artefakt. */
  reporter: process.env.CI
    ? [
        ['list'],
        ['github'],
        ['json', { outputFile: 'test-results/results.json' }],
        ['html', { open: 'never' }],
      ]
    : 'html',
  expect: {
    /* Firefox/WebKit rendern auf den CI-Runnern merklich langsamer als Chromium */
    timeout: 10000,
  },
  /* Global timeout for all tests */
  timeout: 60000, // 60 seconds per test
  /* Shared settings for all the projects below. See https://playwright.dev/docs/api/class-testoptions. */
  use: {
    /* Base URL to use in actions like `await page.goto('/')`. */
    baseURL,
    /* Anonym mit abgewähltem Cookie-Banner. Specs mit eingeloggtem Nutzer holen sich per test.use den Zustand
     * aus dem Setup-Projekt (e2e/auth-state.ts), statt selbst login() aufzurufen. */
    storageState: anonymousStorageState(baseURL),
    /* Set larger viewport to "zoom out" and see more of the app */
    viewport: { width: 1920, height: 1080 },

    /* Traces enthalten Cookies und Netzverkehr samt Session-Tokens des Testaccounts. Das Repo ist öffentlich und
     * CI-Artefakte sind für jeden GitHub-Nutzer abrufbar; deshalb in CI keine Traces. Fehlschläge in CI erklärt
     * e2e/diagnostics.ts; lokal bleibt der Trace für Wiederholungen. See https://playwright.dev/docs/trace-viewer */
    trace: process.env.CI ? 'off' : 'on-first-retry',

    /* Capture screenshot on failure */
    screenshot: 'only-on-failure',

    /* Navigation timeout */
    navigationTimeout: 30000,

    /* Action timeout */
    actionTimeout: 10000,
  },

  /* Configure projects for major browsers */
  /* Jedes Browser-Projekt hängt von einem Setup-Projekt ab, das den Testaccount einmal anmeldet und den
   * storageState speichert (e2e/auth.setup.ts). --project=<browser> startet das passende Setup mit. */
  projects: [
    {
      name: 'setup-chromium',
      testMatch: /e2e\/auth\.setup\.ts$/,
      use: { ...devices['Desktop Chrome'] },
    },
    {
      name: 'setup-firefox',
      testMatch: /e2e\/auth\.setup\.ts$/,
      use: { ...devices['Desktop Firefox'] },
    },
    {
      name: 'setup-webkit',
      testMatch: /e2e\/auth\.setup\.ts$/,
      use: { ...devices['Desktop Safari'] },
    },

    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
      dependencies: ['setup-chromium'],
    },

    {
      name: 'firefox',
      use: { ...devices['Desktop Firefox'] },
      dependencies: ['setup-firefox'],
    },

    {
      name: 'webkit',
      use: { ...devices['Desktop Safari'] },
      dependencies: ['setup-webkit'],
    },

    /* Test against mobile viewports. */
    // {
    //   name: 'Mobile Chrome',
    //   use: { ...devices['Pixel 5'] },
    // },
    // {
    //   name: 'Mobile Safari',
    //   use: { ...devices['iPhone 12'] },
    // },

    /* Test against branded browsers. */
    // {
    //   name: 'Microsoft Edge',
    //   use: { ...devices['Desktop Edge'], channel: 'msedge' },
    // },
    // {
    //   name: 'Google Chrome',
    //   use: { ...devices['Desktop Chrome'], channel: 'chrome' },
    // },
  ],

  /* Run your local dev server before starting the tests */
  webServer: {
    // Use production server in CI (after build), dev server locally
    command: process.env.CI ? 'npm run start' : 'npm run dev',
    url: 'http://localhost:3000',
    reuseExistingServer: !process.env.CI,
    timeout: 120000, // 2 minutes to allow Next.js to compile
  },
});

