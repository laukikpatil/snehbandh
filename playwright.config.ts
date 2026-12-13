import { defineConfig, devices } from "@playwright/test";

const port = 3100;
export const servicesPort = 3199;

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  // Quiet output: only failures are printed in detail.
  reporter: process.env.CI ? [["dot"], ["github"]] : "dot",
  use: {
    baseURL: `http://localhost:${port}`,
    trace: "off",
  },
  // Every journey runs at phone width and desktop width.
  projects: [
    { name: "phone", use: { ...devices["Pixel 7"] } },
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
  ],
  webServer: [
    {
      // Stand-in for Supabase and Resend (see e2e/support/stand-in-services.mjs).
      command: `node e2e/support/stand-in-services.mjs`,
      url: `http://localhost:${servicesPort}/health`,
      env: { PORT: String(servicesPort) },
      reuseExistingServer: !process.env.CI,
    },
    {
      command: `npm run build && npm run start -- --port ${port}`,
      url: `http://localhost:${port}/en`,
      env: {
        SUPABASE_URL: `http://localhost:${servicesPort}`,
        SUPABASE_SECRET_KEY: "test-secret-key",
        SUPABASE_PUBLISHABLE_KEY: "test-publishable-key",
        RESEND_API_KEY: "test-resend-key",
        RESEND_API_URL: `http://localhost:${servicesPort}/emails`,
        ENQUIRY_INBOX: "inbox@example.org",
        EMAIL_FROM: "Snehabandh website <website@example.org>",
      },
      reuseExistingServer: !process.env.CI,
      timeout: 180_000,
      stdout: "ignore",
    },
  ],
});
