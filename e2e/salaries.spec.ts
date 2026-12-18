import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

// Salaries: a super admin adds an employee and sets their pay; accounts staff
// give an advance, record the month's salary (recovering the advance) and
// open the payslip; overtime above the set pay waits for a super admin. The
// database is imitated by e2e/support/stand-in-salaries.mjs, shared by both
// screen sizes, so names are kept apart by screen size.

const WCAG_AA = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];

async function expectAccessible(page: Page) {
  await expect(page).toHaveTitle(/\S/);
  const results = await new AxeBuilder({ page }).withTags(WCAG_AA).analyze();
  expect(results.violations).toEqual([]);
}

async function signInAs(page: Page, email: string) {
  await page.context().clearCookies(); // signs out whoever was signed in
  await page.goto("/en/admin/sign-in");
  await page.getByRole("button", { name: "Sign in with Google" }).click();
  await page.getByRole("link", { name: email }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Today" })).toBeVisible();
}

async function addEmployee(page: Page, name: string, salary: string) {
  await page.goto("/en/admin/accounts/salaries/employees");
  await page.getByRole("textbox", { name: "Full name" }).fill(name);
  await page.getByRole("textbox", { name: "Job" }).fill("Cook");
  await page.getByRole("textbox", { name: "Date of joining" }).fill("2025-04-01");
  await page.getByRole("textbox", { name: "Monthly salary, in rupees" }).fill(salary);
  await page.getByRole("checkbox", { name: "PF" }).check();
  await page.getByRole("button", { name: "Save the employee" }).click();
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
}

const checkSummary = (page: Page) => page.getByRole("alert").filter({ hasText: "Please check the following" });

test("an advance is given and recovered from the month's salary, with a payslip", async ({ page }, testInfo) => {
  const name = `Sunita Pawar ${testInfo.project.name}`;

  // Accounts staff cannot add employees or set pay.
  await signInAs(page, "accountant@example.org");
  await page.goto("/en/admin/accounts/salaries/employees");
  await expect(page.getByText("Only a super admin can add employees or change their pay.")).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Full name" })).toHaveCount(0);

  await signInAs(page, "super@example.org");
  await page.goto("/en/admin/accounts/salaries/employees");
  await page.getByRole("button", { name: "Save the employee" }).click();
  await expect(checkSummary(page)).toContainText("Full name");
  await expectAccessible(page);
  await addEmployee(page, name, "15,000");
  await expect(page.getByText("₹15,000", { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Change details or pay" })).toBeVisible();
  await expectAccessible(page);

  // The accounts person gives an advance from the employee's page.
  await signInAs(page, "accountant@example.org");
  await page.goto("/en/admin/accounts/salaries/employees");
  await page.getByRole("link", { name: `Open the page for ${name}` }).click();
  await expect(page.getByRole("heading", { name: "Change details or pay" })).toHaveCount(0);
  await page.getByRole("combobox", { name: "Paid from" }).selectOption({ label: "Cash box" });
  await page.getByRole("textbox", { name: "Amount, in rupees" }).fill("2,000");
  await page.getByRole("radio", { name: "Cash" }).check();
  await page.getByRole("textbox", { name: "What it is for" }).fill("Festival advance");
  await page.getByRole("button", { name: "Save the advance" }).click();
  await expect(page.getByText("Advance still to recover: ₹2,000")).toBeVisible();
  await expectAccessible(page);

  // The month's salary, recovering the advance.
  await page.goto("/en/admin/accounts/salaries");
  const row = page.getByRole("listitem").filter({ hasText: name });
  await expect(row).toContainText("Not recorded yet");
  await expectAccessible(page);
  await row.getByRole("link", { name: /^Record salary/ }).click();
  await expect(page.getByText("Monthly salary ₹15,000.")).toBeVisible();
  await page.getByRole("textbox", { name: /^PF/ }).fill("1,800");
  await page.getByRole("textbox", { name: /^Advance recovered/ }).fill("2,500");
  await page.getByRole("combobox", { name: "Paid from" }).selectOption({ label: "Bank account (to be named)" });
  await page.getByRole("radio", { name: "Bank transfer" }).check();
  await page.getByRole("button", { name: "Save the salary" }).click();
  await expect(checkSummary(page)).toContainText("That is more than the advance still to recover.");
  await expect(page.getByRole("textbox", { name: /^PF/ })).toHaveValue("1,800");
  await expectAccessible(page);
  await page.getByRole("textbox", { name: /^Advance recovered/ }).fill("2,000");
  await page.getByRole("button", { name: "Save the salary" }).click();

  const payslip = page.getByRole("article", { name: new RegExp(`Payslip: ${name}`) });
  await expect(payslip).toContainText("Net pay: ₹11,200");
  await expect(payslip).toContainText("Rupees Eleven Thousand Two Hundred only");
  await expect(payslip).not.toContainText("Leave without pay");
  await expect(page.getByRole("button", { name: "Print or save as PDF" })).toBeVisible();
  await expectAccessible(page);

  // Paid on the month's list; the same month cannot be recorded twice.
  await page.getByRole("link", { name: "Back to salaries" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: name })).toContainText("Paid");
  await expect(page.getByRole("listitem").filter({ hasText: name }).getByRole("link", { name: /^Record salary/ })).toHaveCount(0);
});

test("overtime above the set pay waits for a super admin", async ({ page }, testInfo) => {
  const name = `Ravi More ${testInfo.project.name}`;
  await signInAs(page, "super@example.org");
  await addEmployee(page, name, "12,000");

  await signInAs(page, "accountant@example.org");
  await page.goto("/en/admin/accounts/salaries");
  await page.getByRole("listitem").filter({ hasText: name }).getByRole("link", { name: /^Record salary/ }).click();
  await page.getByRole("textbox", { name: /^Overtime/ }).fill("3000");
  await page.getByRole("textbox", { name: /^PF/ }).fill("1000");
  await page.getByRole("combobox", { name: "Paid from" }).selectOption({ label: "Bank account (to be named)" });
  await page.getByRole("radio", { name: "Bank transfer" }).check();
  await page.getByRole("button", { name: "Save the salary" }).click();
  await expect(page.getByText("Overtime makes it more than the monthly salary")).toBeVisible();
  await expect(page.getByText("A super admin needs to approve this salary.")).toBeVisible();

  await signInAs(page, "super@example.org");
  await page.goto("/en/admin/accounts");
  const waiting = page.getByRole("listitem").filter({ hasText: `₹14,000 salary for ${name}` });
  await expect(waiting).toContainText("recorded by accountant@example.org");
  await expectAccessible(page);
  await waiting.getByRole("link", { name: /^Open to approve or reject/ }).click();
  await page.getByRole("button", { name: "Approve the salary" }).click();
  await expect(page.getByText("Status: Paid")).toBeVisible();
  await expect(page.getByText("Decided by super@example.org")).toBeVisible();
});
