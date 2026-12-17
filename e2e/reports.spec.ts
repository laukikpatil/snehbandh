import AxeBuilder from "@axe-core/playwright";
import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";

// The Reports screen: super admins see a month's totals, the last 12 months
// and a spreadsheet download; other staff do not. The stand-in
// (e2e/support/stand-in-reports.mjs) returns fixed sample numbers.

const WCAG_AA = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];

async function expectAccessible(page: Page) {
  await expect(page).toHaveTitle(/\S/);
  const results = await new AxeBuilder({ page }).withTags(WCAG_AA).analyze();
  expect(results.violations).toEqual([]);
}

async function signInAs(page: Page, email: string) {
  await page.goto("/en/admin/sign-in");
  await page.getByRole("button", { name: "Sign in with Google" }).click();
  await page.getByRole("link", { name: email }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Today" })).toBeVisible();
}

const monthName = (offset: number) => {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
  const [y, m] = today.split("-").map(Number);
  return new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric", timeZone: "UTC" }).format(
    new Date(Date.UTC(y, m - 1 + offset, 1)),
  );
};

test("a super admin reads a month's report and downloads the spreadsheet", async ({ page }) => {
  await signInAs(page, "super@example.org");
  await page.getByRole("navigation", { name: "Staff menu" }).getByRole("link", { name: "Reports" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Reports" })).toBeVisible();
  await expect(page.getByRole("heading", { level: 2, name: monthName(0) })).toBeVisible();
  await expect(page.getByText("This month is not over yet")).toBeVisible();

  const beds = page.getByRole("region", { name: "Beds used" });
  await expect(beds).toContainText("90%");
  await expect(beds).toContainText("270 of 300");
  await expect(page.getByRole("region", { name: "Money received" })).toContainText("₹82,500");
  await expect(page.getByRole("region", { name: "Enquiries" })).toContainText("2 (33%)");
  await expect(page.getByRole("region", { name: "Volunteers and events" })).toContainText("3");
  await expect(page.getByRole("region", { name: "The last 12 months, newest first" }).getByRole("row")).toHaveCount(13);
  await expectAccessible(page);

  await page.getByRole("combobox", { name: "Month" }).selectOption({ label: monthName(-1) });
  await page.getByRole("button", { name: "Show" }).click();
  await expect(page.getByRole("heading", { level: 2, name: monthName(-1) })).toBeVisible();
  await expect(page.getByText("This month is not over yet")).toHaveCount(0);

  const downloading = page.waitForEvent("download");
  await page.getByRole("link", { name: "Download as a spreadsheet" }).click();
  const file = await downloading;
  expect(file.suggestedFilename()).toMatch(/^snehabandh-report-\d{4}-\d{2}\.csv$/);
  const lines = (await readFile(await file.path(), "utf8")).trim().split(/\r\n/);
  expect(lines).toHaveLength(13);
  expect(lines[0]).toContain("Beds used (%)");
  expect(lines[12]).toContain(",90,");
});

test("staff who are not super admins do not see reports", async ({ page }) => {
  await signInAs(page, "staff@example.org");
  await expect(page.getByRole("navigation", { name: "Staff menu" }).getByRole("link", { name: "Reports" })).toHaveCount(0);
  await page.goto("/en/admin/reports");
  await expect(page.getByText("Only super admins can see reports.")).toBeVisible();
  const response = await page.request.get("/en/admin/reports/download");
  expect(response.status()).toBe(403);
  await expectAccessible(page);
});
