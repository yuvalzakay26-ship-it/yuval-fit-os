import { defineConfig, devices } from "@playwright/test";

// QA harness for Yuval Fit OS. The `test:e2e` script builds once, then three
// production servers (`next start`) run from that single read-only build:
//   :3939  NUTRITION_AI_MOCK=1  → AI enabled; scan card is active (mock draft).
//   :3940  dummy key, no NUTRITION_AI_ENABLED → AI disabled (production state).
//   :3941  NUTRITION_AI_ENABLED=1 + dummy key → proves anonymous AI requests are
//          rejected even if the switch is ever turned on.
//
// Run:  npx playwright install chromium   (first time, downloads the browser)
//       npm run test:e2e
export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  retries: 0,
  reporter: "list",
  use: {
    locale: "he-IL",
  },
  projects: [
    {
      // AI enabled (mock) — runs every spec except the disabled-state ones and
      // public-access (which runs on :3941).
      name: "mobile-390",
      testIgnore: /(nutrition-photo-disabled|ai-endpoint-disabled|public-access)\.spec\.ts/,
      use: {
        ...devices["Pixel 5"],
        viewport: { width: 390, height: 844 },
        baseURL: "http://localhost:3939",
      },
    },
    {
      // AI disabled (no key, no mock) — runs only the disabled-state spec.
      name: "no-ai-390",
      testMatch: /(nutrition-photo-disabled|ai-endpoint-disabled)\.spec\.ts/,
      use: {
        ...devices["Pixel 5"],
        viewport: { width: 390, height: 844 },
        baseURL: "http://localhost:3940",
      },
    },
    {
      // Public access (no auth) at 360px and 390px.
      name: "public-360",
      testMatch: /public-access\.spec\.ts/,
      use: {
        ...devices["Pixel 5"],
        viewport: { width: 360, height: 740 },
        baseURL: "http://localhost:3941",
      },
    },
    {
      name: "public-390",
      testMatch: /public-access\.spec\.ts/,
      use: {
        ...devices["Pixel 5"],
        viewport: { width: 390, height: 844 },
        baseURL: "http://localhost:3941",
      },
    },
  ],
  webServer: [
    {
      command: "next start -p 3939",
      url: "http://localhost:3939/api/nutrition/analyze-photo",
      reuseExistingServer: false,
      timeout: 120_000,
      env: {
        NUTRITION_AI_MOCK: "1",
      },
    },
    {
      command: "next start -p 3940",
      url: "http://localhost:3940/api/nutrition/analyze-photo",
      reuseExistingServer: false,
      timeout: 120_000,
      env: {
        // A dummy key WITHOUT the explicit NUTRITION_AI_ENABLED switch — proves a
        // key alone never activates the AI feature (ai-endpoint-disabled.spec).
        NUTRITION_AI_API_KEY: "e2e-dummy-not-a-key",
      },
    },
    {
      command: "next start -p 3941",
      url: "http://localhost:3941/",
      reuseExistingServer: false,
      timeout: 120_000,
      env: {
        NUTRITION_AI_ENABLED: "1",
        NUTRITION_AI_API_KEY: "e2e-dummy-not-a-key",
      },
    },
  ],
});
