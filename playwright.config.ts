import { defineConfig, devices } from "@playwright/test";

const PORT = 3100;
// A dedicated database: the global setup wipes the generated weeks of the dev user.
const DATABASE_URL = process.env.E2E_DATABASE_URL ?? "postgres://postgres@127.0.0.1:5544/mugitu_e2e";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "list",
  globalSetup: "./e2e/global-setup.ts",
  use: {
    ...devices["Pixel 7"],
    baseURL: `http://localhost:${PORT}`,
    viewport: { width: 390, height: 844 },
    trace: "retain-on-failure",
  },
  webServer: {
    command: `pnpm db:migrate && pnpm db:seed && pnpm exec next dev --port ${PORT}`,
    url: `http://localhost:${PORT}/login`,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
    env: {
      DATABASE_URL,
      DEV_AUTH_BYPASS: "true",
      DEV_AUTH_EMAIL: "e2e@localhost",
      ALLOWED_EMAILS: "e2e@localhost",
      // Fake Garmin server started by e2e/global-setup.ts
      GARMIN_PERSONAL_API_BASE_URL: "http://127.0.0.1:3199",
      TOKEN_ENCRYPTION_KEY: "ZTJlLXRlc3Qta2V5LTMyLWJ5dGVzLWxvbmctX19fX18=",
      CRON_SECRET: "e2e-cron-secret",
    },
  },
});
