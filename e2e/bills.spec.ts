import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

// Bills and expenses: any staff member sends a bill photo to the accounts
// inbox; accounts staff record it as a bill, pay bills in parts, and a payment
// above the approval limit waits for a super admin. The database is imitated
// by e2e/support/stand-in-bills.mjs, shared by both screen sizes, so names and
// amounts are kept apart by screen size.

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

const checkSummary = (page: Page) => page.getByRole("alert").filter({ hasText: "Please check the following" });

test("staff send a bill photo, and accounts staff record it from the inbox", async ({ page }, testInfo) => {
  const size = testInfo.project.name;
  const note = `Gas cylinder for the kitchen ${size}`;
  const jpeg = await page.screenshot({ type: "jpeg", quality: 60 });

  await signInAs(page, "staff@example.org");
  const menu = page.getByRole("navigation", { name: "Staff menu" });
  await expect(menu.getByRole("link", { name: "Accounts" })).toHaveCount(0);
  await menu.getByRole("link", { name: "Send a bill" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Send a bill" })).toBeVisible();
  await expectAccessible(page);

  // Without a photo, the form says so and keeps the note.
  await page.getByRole("textbox", { name: /^Note/ }).fill(note);
  await page.getByRole("button", { name: "Send the bill" }).click();
  await expect(checkSummary(page)).toContainText("Please choose a photograph.");
  await expect(page.getByRole("textbox", { name: /^Note/ })).toHaveValue(note);

  await page.locator("input[type=file]").setInputFiles({ name: "gas.jpg", mimeType: "image/jpeg", buffer: jpeg });
  await page.getByRole("textbox", { name: /^Amount/ }).fill("950");
  await page.getByRole("button", { name: "Send the bill" }).click();
  await expect(page.getByText("Sent. Thank you: the accounts person will record it.")).toBeVisible();
  const mine = page.getByRole("listitem").filter({ hasText: note });
  await expect(mine).toContainText("Waiting for the accounts person");
  await expectAccessible(page);

  // The accounts person records it as a bill, paid from the cash box.
  await signInAs(page, "accountant@example.org");
  await page.goto("/en/admin/accounts");
  await page.getByRole("link", { name: /^Accounts inbox/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Accounts inbox" })).toBeVisible();
  const sent = page.getByRole("listitem").filter({ hasText: note });
  await expect(sent.getByRole("img", { name: "Bill photo sent by staff@example.org" })).toBeVisible();
  await expect(sent).toContainText("Amount they wrote: ₹950");
  await expectAccessible(page);
  await sent.getByRole("link", { name: /Record as a bill: sent by staff@example.org/ }).click();

  await expect(page.getByRole("heading", { level: 1, name: "Record a bill or expense" })).toBeVisible();
  await expect(page.getByRole("img", { name: "The photo that was sent" })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Bill amount, in rupees" })).toHaveValue("950");
  await page.getByRole("textbox", { name: "Supplier or shop" }).fill(`Kagal Gas Agency ${size}`);
  await page.getByRole("combobox", { name: "What is it for?" }).selectOption({ label: "Food and groceries" });
  // Payment details appear only once "paid" is chosen.
  await expect(page.getByRole("combobox", { name: "Paid from" })).toHaveCount(0);
  await page.getByRole("radio", { name: "Yes, paid in full already" }).check();
  await page.getByRole("combobox", { name: "Paid from" }).selectOption({ label: "Cash box" });
  await page.getByRole("radio", { name: "Cash" }).check();
  await expectAccessible(page);
  await page.getByRole("button", { name: "Save the bill" }).click();

  await expect(page.getByRole("heading", { level: 1, name: `Bill from Kagal Gas Agency ${size}` })).toBeVisible();
  await expect(page.getByText("Paid · Paid ₹950 · left to pay ₹0")).toBeVisible();
  await expect(page.getByRole("img", { name: `Photo of the bill from Kagal Gas Agency ${size}` })).toBeVisible();
  await expectAccessible(page);

  // It is out of the inbox and in the cash box's cash book.
  await page.goto("/en/admin/accounts/inbox");
  await expect(page.getByRole("listitem").filter({ hasText: note })).toHaveCount(0);
  await page.goto("/en/admin/accounts");
  await page.getByRole("link", { name: "Open the cash book for Cash box" }).click();
  const line = page.getByRole("row").or(page.getByRole("listitem")).filter({ hasText: `Kagal Gas Agency ${size}` });
  await expect(line).toContainText("₹950");
  await expect(line.getByRole("link", { name: `Open the bill from Kagal Gas Agency ${size}` })).toBeVisible();
});

test("a bill is paid in parts, and a large payment waits for a super admin", async ({ page }, testInfo) => {
  const size = testInfo.project.name;
  const vendor = `Kagal Electricals ${size}`;
  const number = `INV-${size}`;

  await signInAs(page, "accountant@example.org");
  await page.goto("/en/admin/accounts/bills/new");
  await page.getByRole("textbox", { name: "Supplier or shop" }).fill(vendor);
  await page.getByRole("textbox", { name: /^Bill number/ }).fill(number);
  await page.getByRole("combobox", { name: "What is it for?" }).selectOption({ label: "Other expenses" });
  await page.getByRole("textbox", { name: "Details" }).fill("Wiring for the new rooms");
  await page.getByRole("textbox", { name: "Bill amount, in rupees" }).fill("25,000");
  await page.getByRole("textbox", { name: /^GST included/ }).fill("30000");
  await page.getByRole("textbox", { name: /^Supplier's GSTIN/ }).fill("not a gstin");
  await page.getByRole("radio", { name: "No, it is to be paid later" }).check();
  await page.getByRole("button", { name: "Save the bill" }).click();
  await expect(checkSummary(page)).toContainText("GST included");
  await expect(checkSummary(page)).toContainText("Supplier's GSTIN");
  await expect(page.getByRole("textbox", { name: "Supplier or shop" })).toHaveValue(vendor);
  await page.getByRole("textbox", { name: /^GST included/ }).fill("3,814");
  await page.getByRole("textbox", { name: /^Supplier's GSTIN/ }).fill("27aapfu0939f1zv");
  await page.getByRole("button", { name: "Save the bill" }).click();
  await expect(page.getByRole("heading", { level: 1, name: `Bill from ${vendor}` })).toBeVisible();
  await expect(page.getByText("Not paid · Paid ₹0 · left to pay ₹25,000")).toBeVisible();
  await expect(page.getByText("27AAPFU0939F1ZV")).toBeVisible();

  // A part payment under the limit counts at once.
  const pay = async (amount: string) => {
    await page.getByRole("combobox", { name: "Paid from" }).selectOption({ label: "Cash box" });
    await page.getByRole("textbox", { name: "Amount paid, in rupees" }).fill(amount);
    await page.getByRole("radio", { name: "Cash" }).check();
    await page.getByRole("button", { name: "Save the payment" }).click();
  };
  await pay("30000");
  await expect(checkSummary(page)).toContainText("more than is left to pay");
  await pay("5000");
  await expect(page.getByText("Part paid · Paid ₹5,000 · left to pay ₹20,000")).toBeVisible();
  // Above the ₹10,000 limit: it waits.
  await pay("15000");
  await expect(page.getByText("Part paid · Paid ₹5,000 · left to pay ₹5,000 · ₹15,000 waiting for approval")).toBeVisible();
  await expect(page.getByText("A super admin needs to approve this payment.")).toBeVisible();
  await expectAccessible(page);

  // The same bill again is caught.
  await page.goto("/en/admin/accounts/bills/new");
  await page.getByRole("textbox", { name: "Supplier or shop" }).fill(vendor.toUpperCase());
  await page.getByRole("textbox", { name: /^Bill number/ }).fill(number);
  await page.getByRole("combobox", { name: "What is it for?" }).selectOption({ label: "Other expenses" });
  await page.getByRole("textbox", { name: "Details" }).fill("Wiring again");
  await page.getByRole("textbox", { name: "Bill amount, in rupees" }).fill("25000");
  await page.getByRole("radio", { name: "No, it is to be paid later" }).check();
  await page.getByRole("button", { name: "Save the bill" }).click();
  await expect(page.getByRole("heading", { name: "This bill may be recorded already" })).toBeVisible();
  await expect(page.getByRole("checkbox", { name: "It is a different bill: record it anyway" })).toBeVisible();
  await expectAccessible(page);

  // A super admin approves it from the accounts overview.
  await signInAs(page, "super@example.org");
  await page.goto("/en/admin/accounts");
  const waiting = page.getByRole("listitem").filter({ hasText: `₹15,000 to ${vendor}` });
  await expect(waiting).toContainText("recorded by accountant@example.org");
  await waiting.getByRole("link", { name: /Open to approve or reject: ₹15,000/ }).click();
  await page.getByRole("button", { name: "Approve the payment" }).click();
  await expect(page.getByText("Part paid · Paid ₹20,000 · left to pay ₹5,000")).toBeVisible();
  await expect(page.getByText("Decided by super@example.org")).toBeVisible();
  await expectAccessible(page);

  // The bills list shows it still to pay.
  await page.goto("/en/admin/accounts/bills");
  await expect(page.getByRole("heading", { level: 1, name: "Bills and expenses" })).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: vendor })).toContainText("left to pay ₹5,000");
  await expectAccessible(page);
});
