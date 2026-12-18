import AxeBuilder from "@axe-core/playwright";
import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";

// Balances and hand-over: accounts staff count the cash (a difference needs a
// note), add a bank statement whose lines are paired with recorded money, set
// aside a line that needs no record, and download the accountant's zip; a
// month can be closed only once it is over. The database is imitated by
// e2e/support/stand-in-balances.mjs, shared by both screen sizes and other
// tests, so amounts and notes are kept apart by screen size.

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

const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
const bankDay = () => today().split("-").reverse().join("/"); // 31/12/2026, as banks write it

test("the cash is counted, and a difference needs a note", async ({ page }, testInfo) => {
  const note = `Milk money not yet recorded (${testInfo.project.name})`;
  await signInAs(page, "accountant@example.org");
  await page.goto("/en/admin/accounts");
  await page.getByRole("link", { name: "Count the cash" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Count the cash" })).toBeVisible();
  await expectAccessible(page);

  // Other tests may add more cash boxes.
  await page.getByRole("combobox", { name: "Cash box" }).selectOption({ label: "Cash box" });
  await page.getByRole("textbox", { name: "Cash counted (₹)" }).fill("0");
  await page.getByRole("button", { name: "Save the count" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "The cash counted" })).toContainText("not the same as the book");
  await page.getByRole("textbox", { name: /^Note/ }).fill(note);
  await page.getByRole("button", { name: "Save the count" }).click();
  await expect(page.getByRole("status")).toContainText("The count is saved");
  const row = page.getByRole("listitem").filter({ hasText: note });
  // Other tests move cash, so the book may be above or below nothing.
  await expect(row).toContainText(/₹[\d,]+ (short|over)\./);
  await expect(row).toContainText("Counted by accountant@example.org");
  await expectAccessible(page);
});

test("a bank statement is added, paired with recorded money, and the hand-over downloads", async ({ page }, testInfo) => {
  const phone = testInfo.project.name.includes("phone");
  const amount = phone ? 7312 : 7311;
  const donor = `Ravi Kulkarni ${testInfo.project.name}`;
  const charges = phone ? "SMS CHARGES PHONE" : "SMS CHARGES DESKTOP";

  await signInAs(page, "accountant@example.org");
  // Money that reached the bank, recorded here.
  await page.goto("/en/admin/accounts/money-in");
  await page.getByRole("combobox", { name: "Into which account?" }).selectOption({ label: "Bank account (to be named)" });
  await page.getByRole("combobox", { name: "What kind of money is it?" }).selectOption({ label: "Donations received" });
  await page.getByRole("textbox", { name: /^Amount/ }).fill(String(amount));
  await page.getByRole("radio", { name: "Bank transfer" }).check();
  await page.getByRole("textbox", { name: /^Received from/ }).fill(donor);
  await page.getByRole("textbox", { name: /^What it is for/ }).fill("Donation for the garden");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

  await page.goto("/en/admin/accounts");
  await page.getByRole("link", { name: "Bank statements" }).click();
  await expectAccessible(page);
  await page.getByRole("link", { name: "Open the statement for Bank account (to be named)" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Bank statement: Bank account (to be named)" })).toBeVisible();
  await expectAccessible(page);

  // An Excel file is refused with a way forward.
  const file = page.getByLabel("Statement file (CSV)");
  await file.setInputFiles({ name: "statement.xlsx", mimeType: "application/octet-stream", buffer: Buffer.from("PK\u0003\u0004rest") });
  await page.getByRole("button", { name: "Add the statement" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Please check" })).toContainText("This is an Excel file");

  const csv = [
    "Txn Date,Description,Ref No./Cheque No.,Debit,Credit,Balance",
    `${bankDay()},NEFT ${donor.toUpperCase()},REF${amount},,"${amount.toLocaleString("en-IN")}.00",`,
    `${bankDay()},${charges},,17.70,,`,
  ].join("\n");
  const statement = { name: "statement.csv", mimeType: "text/csv", buffer: Buffer.from(csv) };
  await file.setInputFiles(statement);
  await page.getByRole("button", { name: "Add the statement" }).click();
  await expect(page.getByRole("status")).toContainText("New lines added: 2. Already there: 0. Paired with recorded lines: 1.");

  // Adding the same statement again adds nothing twice.
  await page.getByLabel("Statement file (CSV)").setInputFiles(statement);
  await page.getByRole("button", { name: "Add the statement" }).click();
  await expect(page.getByRole("status")).toContainText("New lines added: 0. Already there: 2.");

  const paired = page.getByRole("listitem").filter({ hasText: `NEFT ${donor.toUpperCase()}` });
  await expect(paired).toContainText(`Paired with: Money in or move: ${donor}`);
  const unpaired = page.getByRole("listitem").filter({ hasText: charges });
  await expect(unpaired).toContainText("₹17.70 out");
  await expect(unpaired).toContainText("No recorded line in this account has this amount");
  await expectAccessible(page);

  await unpaired.getByRole("textbox", { name: /^Or set it aside/ }).fill("Bank charge, to be recorded next month");
  await unpaired.getByRole("button", { name: "Set aside" }).click();
  const setAside = page.getByRole("listitem").filter({ hasText: charges });
  await expect(setAside).toContainText("Set aside: Bank charge, to be recorded next month");
  await expect(setAside.getByRole("button", { name: "Undo set aside" })).toBeVisible();
  await expectAccessible(page);

  // The hand-over for this financial year has the donation, as a zip file.
  await page.goto("/en/admin/accounts");
  await page.getByRole("link", { name: "Hand-over to the accountant" }).click();
  const year = Number(today().slice(0, 4)) - (Number(today().slice(5, 7)) < 4 ? 1 : 0);
  await page.getByRole("combobox", { name: "Month or year" }).selectOption(`fy${year}`);
  await page.getByRole("button", { name: "Show" }).click();
  await expect(page.getByRole("row", { name: /Donations received/ })).toBeVisible();
  await expectAccessible(page);
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Download for the accountant (zip)" }).click(),
  ]);
  expect(download.suggestedFilename()).toBe(`snehabandh-accounts-fy${year}.zip`);
  const zip = await readFile(await download.path());
  expect(zip.subarray(0, 2).toString()).toBe("PK");
  expect(zip.toString("utf8")).toContain(donor);
  await expect(page.getByRole("status")).toContainText("Downloaded");
});

test("a month can be closed only by a super admin, once it is over", async ({ page }) => {
  await signInAs(page, "accountant@example.org");
  await page.goto("/en/admin/accounts/close");
  await expect(page.getByRole("heading", { level: 1, name: "Close a month" })).toBeVisible();
  await expect(page.getByText("No month is closed yet.")).toBeVisible();
  await expectAccessible(page);

  await signInAs(page, "super@example.org");
  await page.goto("/en/admin/accounts/close");
  // The stand-in's accounts start this month, which is not over yet.
  await expect(page.getByText(/can be closed once it is over/)).toBeVisible();
  await expect(page.getByRole("button", { name: /^Close / })).toHaveCount(0);
  await expectAccessible(page);
});
