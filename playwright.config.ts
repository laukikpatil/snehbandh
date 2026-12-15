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
  // The website-content journey changes what every public page shows, so it
  // runs last, at one width after the other, once all other tests are done.
  projects: [
    { name: "phone", use: { ...devices["Pixel 7"] }, testIgnore: /website\.spec\.ts/ },
    { name: "desktop", use: { ...devices["Desktop Chrome"] }, testIgnore: /website\.spec\.ts/ },
    {
      name: "content-phone",
      use: { ...devices["Pixel 7"] },
      testMatch: /website\.spec\.ts/,
      dependencies: ["phone", "desktop"],
    },
    {
      name: "content-desktop",
      use: { ...devices["Desktop Chrome"] },
      testMatch: /website\.spec\.ts/,
      dependencies: ["content-phone"],
    },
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
        RAZORPAY_KEY_ID: "rzp_test_standin",
        RAZORPAY_KEY_SECRET: "test-key-secret",
        RAZORPAY_WEBHOOK_SECRET: "test-webhook-secret",
        RAZORPAY_API_URL: `http://localhost:${servicesPort}/razorpay`,
      },
      reuseExistingServer: !process.env.CI,
      timeout: 180_000,
      stdout: "ignore",
    },
  ],
});
