import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

// The accounts: staff with the accounts mark (and super admins) see balances
// and cash books, record money in, move money between accounts and cancel a
// wrong entry; other staff do not see the accounts; only super admins change
// the settings. The database is imitated by e2e/support/stand-in-accounts.mjs,
// shared by both screen sizes, so amounts are kept apart by screen size.

const WCAG_AA = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];

async function expectAccessible(page: Page) {
  // Staff pages stream their tab title in just after the page itself.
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

test("accounts staff record money in, move money and cancel a wrong entry", async ({ page }, testInfo) => {
  const size = testInfo.project.name;
  const interest = size.includes("phone") ? "1,234" : "2,345";
  await signInAs(page, "accountant@example.org");
  await page.getByRole("navigation", { name: "Staff menu" }).getByRole("link", { name: "Accounts" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Accounts" })).toBeVisible();
  await expect(page.getByText("Cash box", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Accounts settings" })).toHaveCount(0);
  await expectAccessible(page);

  // Nothing filled in: the form says what to fix and keeps the date.
  await page.getByRole("link", { name: "Record money in" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Record money in" })).toBeVisible();
  await page.getByRole("button", { name: "Save" }).click();
  const summary = page.getByRole("alert").filter({ hasText: "Please check the following" });
  await expect(summary).toContainText("Into which account?: Please choose one.");
  await expect(summary).toContainText("Amount, in rupees: Please fill in this field.");
  await expectAccessible(page);

  await page.getByRole("combobox", { name: "Into which account?" }).selectOption({ label: "Bank account (to be named)" });
  await page.getByRole("combobox", { name: "What kind of money is it?" }).selectOption({ label: "Bank interest" });
  await page.getByRole("textbox", { name: "Amount, in rupees" }).fill(interest);
  await page.getByRole("radio", { name: "Bank transfer" }).check();
  await page.getByRole("textbox", { name: "What it is for" }).fill(`Quarterly interest ${size}`);
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Money in" })).toBeVisible();
  await expect(page.getByText(`₹${interest}`)).toBeVisible();
  await expect(page.getByText("Recorded by accountant@example.org")).toBeVisible();

  // It shows in the bank's cash book.
  await page.getByRole("link", { name: "Back to accounts" }).click();
  await page.getByRole("link", { name: "Open the cash book for Bank account (to be named)" }).click();
  await expect(page.getByRole("heading", { level: 1, name: /Cash book: Bank account/ })).toBeVisible();
  // A table on wide screens, a card per line on phones.
  const row = page.getByRole("row").or(page.getByRole("listitem")).filter({ hasText: `Quarterly interest ${size}` });
  await expect(row).toContainText("Bank interest");
  await expect(row).toContainText(`₹${interest}`);
  await expectAccessible(page);

  // Cash paid into the bank.
  await page.goto("/en/admin/accounts/transfer");
  await page.getByRole("combobox", { name: "From which account?" }).selectOption({ label: "Cash box" });
  await page.getByRole("combobox", { name: "To which account?" }).selectOption({ label: "Cash box" });
  await page.getByRole("textbox", { name: "Amount, in rupees" }).fill("500");
  await page.getByRole("textbox", { name: "Why it was moved" }).fill(`Cash paid into the bank ${size}`);
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Please check the following" })).toContainText(
    "Please choose a different account to move the money to.",
  );
  await page.getByRole("combobox", { name: "To which account?" }).selectOption({ label: "Bank account (to be named)" });
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Money moved" })).toBeVisible();

  // A wrong entry is cancelled with a reason, and can't be cancelled twice.
  await page.getByRole("textbox", { name: "Why is it being cancelled?" }).fill("Wrong amount");
  await page.getByRole("button", { name: "Cancel the entry" }).click();
  await expect(page.getByText("This entry was cancelled and is not counted. Reason: Wrong amount")).toBeVisible();
  await expect(page.getByRole("button", { name: "Cancel the entry" })).toHaveCount(0);
  await expectAccessible(page);
});

test("staff without accounts access do not see the accounts", async ({ page }) => {
  await signInAs(page, "staff@example.org");
  await expect(page.getByRole("navigation", { name: "Staff menu" }).getByRole("link", { name: "Accounts" })).toHaveCount(0);
  await page.goto("/en/admin/accounts");
  await expect(page.getByText("Only super admins and staff with accounts access can see the accounts.")).toBeVisible();
  await expect(page.getByText("Cash box")).toHaveCount(0);
  await expectAccessible(page);
});

test("accounts staff cannot change the settings", async ({ page }) => {
  await signInAs(page, "accountant@example.org");
  await page.goto("/en/admin/accounts/settings");
  await expect(page.getByText("Only a super admin can change the accounts settings.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Save settings" })).toHaveCount(0);
});

test("a super admin adds an account and a kind of money, and can give accounts access", async ({ page }, testInfo) => {
  const size = testInfo.project.name;
  await signInAs(page, "super@example.org");
  await page.goto("/en/admin/staff");
  const sanjay = page.getByRole("listitem").filter({ hasText: "staff@example.org" });
  await expect(sanjay.getByRole("button", { name: "Give accounts access" })).toBeVisible();
  const anil = page.getByRole("listitem").filter({ hasText: "accountant@example.org" });
  await expect(anil).toContainText("Accounts staff: can see and record money in and out");

  await page.goto("/en/admin/accounts");
  await page.getByRole("link", { name: "Accounts settings" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Accounts settings" })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Approval limit, in rupees" })).toHaveValue("10000");
  await expectAccessible(page);

  await page.getByRole("textbox", { name: "Account name" }).fill(`Petty cash ${size}`);
  await page.getByRole("radio", { name: "Cash", exact: true }).check();
  await page.getByRole("textbox", { name: "Opening balance, in rupees" }).fill("2,000");
  await page.getByRole("button", { name: "Add the account" }).click();
  await expect(page.getByRole("link", { name: `Change Petty cash ${size}` })).toBeVisible();

  await page.getByRole("textbox", { name: "Account name" }).fill("x");
  await page.getByRole("button", { name: "Add the account" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Please check the following" })).toContainText("Please enter at least 2 letters.");

  await page.getByRole("textbox", { name: "Name of this kind of money" }).fill(`Rent received ${size}`);
  await page.getByRole("radio", { name: "Money in", exact: true }).check();
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByRole("listitem").filter({ hasText: `Rent received ${size}` })).toBeVisible();
});
