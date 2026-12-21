import { defineConfig } from '@playwright/test';

// PW_CHROMIUM lets sandboxed environments point at a preinstalled Chromium; CI installs its own.
const executablePath = process.env.PW_CHROMIUM;

// SCREENS=1 is the pictures run (.github/workflows/screens.yml, portfolio-ops decision 0027): only
// tests/e2e/journey-pictures.spec.ts, on the branch's own build served by `astro preview` on 127.0.0.1
// alone (scripts/serve.mjs listens on every interface), with the results also written as JSON beside
// the pictures. Every other run, including ci.yml's, is unchanged.
const screens = process.env.SCREENS === '1';

// The share question only exists when the build knows an endpoint; tests intercept this address.
const env = { PUBLIC_SHARE_URL: 'https://share.example.test/' };

export default defineConfig({
  testDir: 'tests/e2e',
  retries: process.env.CI ? 1 : 0,
  // Unset (Playwright's default reporter) for every run but the pictures run.
  reporter: screens ? [['list'], ['json', { outputFile: 'test-results/screens-results.json' }]] : undefined,
  use: {
    baseURL: screens ? 'http://127.0.0.1:4321' : 'http://localhost:4321',
    launchOptions: {
      ...(executablePath ? { executablePath } : {}),
      // The pictures run's second guard behind its request filter: no host name resolves in its browser.
      ...(screens ? { args: ['--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1'] } : {}),
    },
  },
  webServer: screens
    ? {
        command: 'npm run build && node_modules/.bin/astro preview --host 127.0.0.1 --port 4321 --ignore-lock',
        url: 'http://127.0.0.1:4321',
        reuseExistingServer: false, // the pictures are always of this checkout's build
        timeout: 120_000,
        env,
      }
    : {
        command: 'npm run build && npm run preview',
        url: 'http://localhost:4321',
        reuseExistingServer: !process.env.CI,
        timeout: 120_000,
        env,
      },
  projects: screens
    ? [{ name: 'screens', testMatch: 'journey-pictures.spec.ts' }]
    : [
        { name: 'mobile-375', use: { viewport: { width: 375, height: 812 } } },
        { name: 'desktop-1280', use: { viewport: { width: 1280, height: 800 } } },
      ],
});
