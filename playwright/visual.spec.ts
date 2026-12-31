import { test, type Page } from '@playwright/test';
import { acceptCookieConsent } from '../e2e/utils';
import { sharedAuthState } from '../e2e/auth-state';
import { POSTHOG_FEATURE_FLAGS } from '../lib/constants';
import path from 'path';
import fs from 'fs';

/**
 * Disables all CSS transitions and animations to ensure deterministic screenshots.
 * This prevents "ghosting" diffs caused by capturing a UI mid-transition.
 */
async function disableAnimations(page: Page) {
  await page.addStyleTag({
    content: `
      *, *::before, *::after {
        transition-property: none !important;
        transform: none !important;
        animation: none !important;
      }
    `,
  });
}

/**
 * Freezes long-running timers so looping demos render the same state in every run.
 * The landing hero runs an endless product-demo simulation (`setTimeout` delays of 4-6 s) that switches
 * tabs and fades elements in and out. Without this, the screenshot catches a random phase of the loop
 * and PostHog reports a visual change on every run. Timers of 4 s or longer never fire, so the demo
 * stays in its first stage. Shorter timers (debounces, transitions, polling) are unaffected.
 * Must run before `page.goto`.
 */
async function freezeLongTimers(page: Page) {
  await page.addInitScript(() => {
    const nativeSetTimeout = window.setTimeout.bind(window);
    window.setTimeout = ((handler: TimerHandler, timeout?: number, ...args: unknown[]) => {
      if (typeof timeout === 'number' && timeout >= 4000) {
        // Truthy dummy id: code that checks `if (timerId)` must not treat the timer as "not scheduled".
        // clearTimeout() with an unknown id is a no-op.
        return -1;
      }
      return nativeSetTimeout(handler, timeout, ...args);
    }) as typeof window.setTimeout;
  });
}

/**
 * Pages whose layout depends on the current day, mapped to the day the screenshots show.
 * /todos marks today in the calendar, so without a fixed day PostHog reports a visual change every day.
 *
 * Only the browser clock is fixed, the server still renders the real date. A page listed here must therefore
 * determine today in the browser (see useHydrated in task-calendar.tsx): React keeps differing class names from
 * the server HTML when hydrating.
 */
const fixedDates: Record<string, string> = {
  '/todos': '2026-12-18T12:00:00Z',
};

/**
 * Scrolls the page from top to bottom incrementally to trigger lazy-loaded images
 * and scroll-based animations (like Intersection Observers).
 */
async function triggerScrollAnimations(page: Page) {
  await page.evaluate(async () => {
    const scrollHeight = document.body.scrollHeight;
    const viewportHeight = window.innerHeight;
    
    // Scroll down in chunks to ensure all observers fire
    for (let i = 0; i < scrollHeight; i += viewportHeight / 2) {
      window.scrollTo(0, i);
      // Increased delay to let JS execution and observers catch up
      await new Promise(r => setTimeout(r, 100));
    }
    // Scroll back to the top
    window.scrollTo(0, 0);
    // Increased settling time
    await new Promise(r => setTimeout(r, 500));
  });
}

/**
 * Waits until every entry animation has finished.
 * framer-motion fades sections in through the Web Animations API, which `disableAnimations` does not reach
 * (`animation: none` only stops CSS animations). Without this wait the screenshot catches sections half faded in, or
 * misses those whose delay has not passed yet, and PostHog reports a visual change depending on the runner's speed.
 * Endless and scroll-driven animations (hero on /funktionen/betriebskosten) never finish and are ignored.
 */
async function waitForEntryAnimations(page: Page) {
  await page.waitForFunction(() =>
    document.getAnimations().every(animation => {
      const endless = animation.effect?.getComputedTiming().endTime === Infinity;
      const scrollDriven = animation.timeline !== document.timeline;
      return endless || scrollDriven || animation.playState !== 'running';
    }),
  undefined, { timeout: 10000 });
}

/**
 * Waits until all visible images are loaded, including CSS backgrounds.
 * `waitForLoadState('networkidle')` does not cover this: it resolves immediately once the page has been idle before,
 * so a slow image that starts loading late would be missing in the screenshot. An image that never loads fails the
 * test instead of ending up as an empty area in a snapshot someone might approve.
 */
async function waitForImages(page: Page) {
  // The predicate must stay synchronous: waitForFunction treats a returned promise as truthy
  await page.waitForFunction(() =>
    [...document.images]
      .filter(image => image.getClientRects().length > 0)
      .every(image => image.complete && image.naturalWidth > 0),
  undefined, { timeout: 15000 });

  // CSS backgrounds report no loading state; decoding the same URL waits for the pending request. Rejects if it fails.
  await page.evaluate(async () => {
    const urls = [...document.querySelectorAll('*')]
      .filter(element => element.getClientRects().length > 0)
      .flatMap(element => [...getComputedStyle(element).backgroundImage.matchAll(/url\("([^"]+)"\)/g)])
      .map(([, url]) => url);
    await Promise.all([...new Set(urls)].map(url => {
      const image = new Image();
      image.src = url;
      return image.decode();
    }));
  });
}

// Highest viewport the screenshots may grow to; browsers cap a single capture at around 16k px.
const MAX_SCREENSHOT_HEIGHT = 15000;

/**
 * Grows the viewport until the dashboard's scroll container shows its whole content.
 * The dashboard shell is exactly one screen high (h-dvh) and only <main> scrolls, so `fullPage: true` alone would
 * capture just the first screen of a page (e.g. only the top charts of an overview). With the taller viewport the
 * whole content is laid out without scrolling and lands in the screenshot. Measured again after each resize,
 * because content sized relative to the viewport can grow with it.
 */
async function expandDashboardScrollContainer(page: Page) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const hiddenHeight = await page.evaluate(() => {
      const main = document.querySelector('main');
      return main ? Math.max(0, main.scrollHeight - main.clientHeight) : 0;
    });
    const viewport = page.viewportSize();
    if (hiddenHeight === 0 || !viewport || viewport.height >= MAX_SCREENSHOT_HEIGHT) return;
    await page.setViewportSize({
      width: viewport.width,
      height: Math.min(viewport.height + hiddenHeight, MAX_SCREENSHOT_HEIGHT),
    });
    // Let charts and resize observers react to the new size
    await page.waitForTimeout(300);
  }
}

// Ensure snapshot directory exists
const snapshotDir = path.join(__dirname, '__snapshots__');


// Array of public pages to screenshot
const publicPages = [
  '/',
  '/preise',
  '/impressum',
  '/datenschutz',
  '/agb',
  '/loesungen/privatvermieter',
  '/loesungen/kleine-mittlere-hausverwaltungen',
  '/loesungen/grosse-hausverwaltungen',
  '/funktionen/wohnungsverwaltung',
  '/funktionen/finanzverwaltung',
  '/funktionen/betriebskosten',
  '/funktionen/mcp-server',
  '/funktionen/api',
  '/warteliste/mobile-app',
  '/warteliste/browser-erweiterung',
];

// Pages behind a feature flag. Without the flag they redirect to the homepage, so the screenshot would show that instead.
const pageFlags: Record<string, string> = {
  '/loesungen/privatvermieter': POSTHOG_FEATURE_FLAGS.SHOW_LOESUNGEN_DROPDOWN,
  '/loesungen/kleine-mittlere-hausverwaltungen': POSTHOG_FEATURE_FLAGS.SHOW_LOESUNGEN_DROPDOWN,
  '/loesungen/grosse-hausverwaltungen': POSTHOG_FEATURE_FLAGS.SHOW_LOESUNGEN_DROPDOWN,
  '/funktionen/mcp-server': POSTHOG_FEATURE_FLAGS.SHOW_MCP_SERVER,
  '/funktionen/api': POSTHOG_FEATURE_FLAGS.SHOW_API,
  '/warteliste/mobile-app': POSTHOG_FEATURE_FLAGS.SHOW_PRODUKTE_DROPDOWN,
  '/warteliste/browser-erweiterung': POSTHOG_FEATURE_FLAGS.SHOW_PRODUKTE_DROPDOWN,
};

/** Answers PostHog's flag request with only this flag switched on. Must run before `page.goto`. */
async function enableFlag(page: Page, key: string) {
  await page.route(/\/flags\/\?/, route => route.fulfill({
    json: {
      flags: { [key]: { key, enabled: true, reason: { code: 'condition_match' }, metadata: { id: 1, version: 1 } } },
      errorsWhileComputingFlags: false,
    },
  }));
}

// Array of authenticated dashboard pages to screenshot
const dashboardPages = [
  '/dashboard',
  '/haeuser',
  '/wohnungen',
  '/mieter',
  '/finanzen',
  '/betriebskosten',
  '/dateien',
  '/todos',
  '/mails',
];

const pagesWithTabs: Record<string, Array<{ tabKey: string; tabText: string }>> = {
  '/haeuser': [
    { tabKey: 'karte', tabText: 'Karte' },
    { tabKey: 'haeuser', tabText: 'Tabelle' },
    { tabKey: 'uebersicht', tabText: 'Auswertung' },
  ],
  '/wohnungen': [
    { tabKey: 'wohnungen', tabText: 'Tabelle' },
    { tabKey: 'uebersicht', tabText: 'Auswertung' },
  ],
  '/mieter': [
    { tabKey: 'mieter', tabText: 'Mieter' },
    { tabKey: 'uebersicht', tabText: 'Übersicht' },
  ],
  '/finanzen': [
    { tabKey: 'finanzen', tabText: 'Transaktionen' },
    { tabKey: 'uebersicht', tabText: 'Übersicht' },
  ],
  '/betriebskosten': [
    { tabKey: 'betriebskosten', tabText: 'Betriebskosten' },
    { tabKey: 'uebersicht', tabText: 'Übersicht' },
  ],
};

interface DashboardTestCase {
  pathStr: string;
  tabInfo?: { tabKey: string; tabText: string };
}

const dashboardTestCases: DashboardTestCase[] = [];

for (const pathStr of dashboardPages) {
  const tabs = pagesWithTabs[pathStr];
  if (tabs) {
    for (const tabInfo of tabs) {
      dashboardTestCases.push({ pathStr, tabInfo });
    }
  } else {
    dashboardTestCases.push({ pathStr });
  }
}

const themes = ['light', 'dark'] as const;

for (const theme of themes) {
  test.describe(`@visual Visual Review - Public Pages (${theme} mode)`, () => {
    test.use({ colorScheme: theme });

    test.beforeAll(() => {
    fs.mkdirSync(snapshotDir, { recursive: true });
  });

  for (const pathStr of publicPages) {
      // Generate a safe filename based on path and theme
      const baseFilename = pathStr === '/' ? 'landing' : `${pathStr.replace(/^\//, '').replace(/\//g, '-')}`;
      const filename = `${baseFilename}-${theme}.png`;

      test(`Public Page: ${pathStr}`, async ({ page }, testInfo) => {
        await freezeLongTimers(page);
        if (pageFlags[pathStr]) await enableFlag(page, pageFlags[pathStr]);
        await page.goto(pathStr);
        await page.waitForLoadState('networkidle');
        if (pageFlags[pathStr]) await page.locator('main h1').first().waitFor({ state: 'visible' });
        await acceptCookieConsent(page);
        await disableAnimations(page);

        // Force the theme using classList.toggle
        await page.evaluate((t) => {
          document.documentElement.classList.toggle('dark', t === 'dark');
          document.documentElement.classList.toggle('light', t === 'light');
        }, theme);

        // Small wait to allow theme switch JS to settle
        await page.waitForTimeout(500);

        // Scroll the page to trigger all animations
        await triggerScrollAnimations(page);

        // Wait for the page to be fully settled
        await page.waitForLoadState('networkidle');
        // Wait for footer as a signal that the long page has rendered
        await page.locator('footer').first().waitFor({ state: 'visible' }).catch(() => {});
        await waitForImages(page);
        await waitForEntryAnimations(page);

        // Capture screenshot for PostHog Visual Review
        // We use page.screenshot instead of expect().toHaveScreenshot to avoid 
        // baseline mismatch errors in CI, as PostHog handles the comparison.
        await page.screenshot({
          path: path.join(snapshotDir, `${testInfo.project.name}-${filename}`),
          fullPage: true,
        });
      });
    }
  });

  test.describe(`@visual Visual Review - Dashboard Pages (${theme} mode)`, () => {
    test.use({ colorScheme: theme });
    // Geteilter Login aus dem Setup-Projekt statt login() vor jedem Screenshot (e2e/auth-state.ts)
    test.use({ storageState: ({ browserName }, use) => use(sharedAuthState(browserName, 'visual')) });

    test.beforeEach(({ browserName }) => {
      // Ohne Zustand würden die Screenshots still die Login-Seite zeigen
      if (!sharedAuthState(browserName, 'visual')) {
        throw new Error(`No auth state for ${browserName}: setup-${browserName} did not log in (VISUAL_TEST_EMAIL/TEST_EMAIL and password set?)`);
      }
    });

    for (const { pathStr, tabInfo } of dashboardTestCases) {
      const baseFilename = tabInfo
        ? `dashboard-${pathStr.replace(/^\//, '').replace(/\//g, '-')}-${tabInfo.tabKey}`
        : `dashboard-${pathStr.replace(/^\//, '').replace(/\//g, '-')}`;
      const filename = `${baseFilename}-${theme}.png`;
      const testTitle = tabInfo
        ? `Dashboard Page: ${pathStr} - ${tabInfo.tabText}`
        : `Dashboard Page: ${pathStr}`;

      test(testTitle, async ({ page }, testInfo) => {
        const fixedDate = fixedDates[pathStr];
        // Only fixes Date, timers keep running. Must be set before page.goto.
        if (fixedDate) await page.clock.setFixedTime(new Date(fixedDate));

        await page.goto(pathStr);
        // Dashboard pages keep background requests open (e.g. slow external APIs); a request that never
        // settles must not fail the test, the waits for main content below decide when the page is ready
        await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});
        await disableAnimations(page);

        // Force the theme using classList.toggle
        await page.evaluate((t) => {
          document.documentElement.classList.toggle('dark', t === 'dark');
          document.documentElement.classList.toggle('light', t === 'light');
        }, theme);

        if (tabInfo) {
          // Only the view switcher's buttons carry aria-pressed; scoping to them avoids collisions with action
          // buttons of the same name (e.g. a second "Häuser" button on /haeuser). In the new layout the views sit in
          // the secondary rail (aside#secondary-rail, outside <main>), on pages without a rail still in <main>.
          await page
            .locator('#secondary-rail button[aria-pressed]:visible, main button[aria-pressed]:visible')
            .filter({ hasText: new RegExp(`^\\s*${tabInfo.tabText}\\s*$`) })
            .first()
            .click();
        }

        // Small wait to allow theme switch and tab transitions to settle
        await page.waitForTimeout(500);

        // Lay out the whole content at once: lazy parts below the first screen render and load before the waits below
        await expandDashboardScrollContainer(page);

        // Scroll the page to trigger all animations
        await triggerScrollAnimations(page);

        await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});

        // Instead of a hard timeout, wait for main content
        await page.locator('main').waitFor({ state: 'visible' });

        // Optional: wait for charts if they exist (with short timeout to avoid stalling on table pages)
        const hasCharts = tabInfo?.tabKey === 'uebersicht' || pathStr === '/dashboard';
        await page.locator('.recharts-wrapper, canvas').first().waitFor({
          state: 'visible',
          timeout: hasCharts ? 5000 : 1500,
        }).catch(() => {});

        // Only <main> scrolls in the dashboard shell: grow the viewport so the whole content is in the screenshot
        await expandDashboardScrollContainer(page);

        // Capture screenshot for PostHog Visual Review
        await page.screenshot({
          path: path.join(snapshotDir, `${testInfo.project.name}-${filename}`),
          fullPage: true,
        });
      });
    }
  });
}
