import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Browser, type Page, type TestInfo } from "@playwright/test";

// Payments: staff record a payment against a booking and get a numbered
// receipt to save as PDF; only a super admin can cancel a receipt. The
// database is imitated by e2e/support/stand-in-payments.mjs.

const WCAG_AA = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];

async function expectAccessible(page: Page) {
  // Staff pages stream their tab title in just after the page itself.
  await expect(page).toHaveTitle(/\S/);
  const results = await new AxeBuilder({ page }).withTags(WCAG_AA).analyze();
  expect(results.violations).toEqual([]);
}

async function newPage(browser: Browser, testInfo: TestInfo): Promise<Page> {
  const { baseURL, viewport, isMobile, hasTouch, userAgent, deviceScaleFactor } = testInfo.project.use;
  return (await browser.newContext({ baseURL, viewport, isMobile, hasTouch, userAgent, deviceScaleFactor })).newPage();
}

async function signInAs(page: Page, email: string) {
  await page.goto("/en/admin/sign-in");
  await page.getByRole("button", { name: "Sign in with Google" }).click();
  await page.getByRole("link", { name: email }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Today" })).toBeVisible();
}

const inIndia = (daysFromNow: number) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date(Date.now() + daysFromNow * 86_400_000));

test("staff record a payment and get a receipt; only a super admin can cancel it", async ({ browser }, testInfo) => {
  const room = `P-${testInfo.project.name}`;
  const guest = `Sunanda Kale ${testInfo.project.name}`;

  const superAdmin = await newPage(browser, testInfo);
  await signInAs(superAdmin, "super@example.org");
  await superAdmin.goto("/en/admin/rooms/types/new");
  await superAdmin.getByRole("textbox", { name: "Name" }).fill(`Payment single ${testInfo.project.name}`);
  await superAdmin.getByRole("button", { name: "Save room type" }).click();
  await superAdmin.getByRole("link", { name: "Add a room", exact: true }).click();
  await superAdmin.getByRole("textbox", { name: "Room number or name" }).fill(room);
  await superAdmin.getByRole("radio", { name: `Payment single ${testInfo.project.name}` }).check();
  await superAdmin.getByRole("group", { name: "Number of beds" }).getByRole("radio", { name: "1" }).check();
  await superAdmin.getByRole("button", { name: "Save room" }).click();
  await expect(superAdmin.getByRole("listitem").filter({ hasText: `Room ${room}` })).toBeVisible();

  const staff = await newPage(browser, testInfo);
  await signInAs(staff, "staff@example.org");
  const params = new URLSearchParams({ stayLength: "short", arrival: inIndia(20), departure: inIndia(25) });
  await staff.goto(`/en/admin/bookings/new?${params}`);
  await staff.getByRole("radio", { name: new RegExp(`Room ${room}, bed A`) }).check();
  await staff.getByRole("textbox", { name: "Guest's name" }).fill(guest);
  await staff.getByRole("textbox", { name: "Phone number for this stay" }).fill("98765 43210");
  await staff.getByRole("button", { name: "Save booking" }).click();
  await expect(staff.getByRole("heading", { level: 1, name: `Booking for ${guest}` })).toBeVisible();
  await expect(staff.getByText("No payments recorded for this booking yet.")).toBeVisible();

  await staff.getByRole("link", { name: "Record a payment" }).click();
  await expect(staff.getByRole("heading", { level: 1, name: "Record a payment" })).toBeVisible();
  await expect(staff.getByRole("textbox", { name: "Received from" })).toHaveValue(guest);
  await expectAccessible(staff);

  // Mistakes are explained before anything is issued.
  await staff.getByRole("textbox", { name: /Amount received/ }).fill("twelve thousand");
  await staff.getByRole("button", { name: "Save and issue receipt" }).click();
  const problems = staff.getByRole("alert").filter({ hasText: "Please check the following" });
  await expect(problems).toContainText("Please enter whole rupees from 1 to 10,00,000");
  await expect(problems).toContainText("Please choose one.");
  await expectAccessible(staff);

  await staff.getByRole("textbox", { name: /Amount received/ }).fill("12,500");
  await staff.getByRole("radio", { name: "UPI" }).check();
  await staff.getByRole("textbox", { name: /Payment reference/ }).fill("123456789012");
  await staff.getByRole("textbox", { name: /What it is for/ }).fill("Advance");
  await staff.getByRole("button", { name: "Save and issue receipt" }).click();

  const receipt = staff.getByRole("article", { name: /^Receipt SB\/\d{4}-\d{2}\/\d{4}$/ });
  await expect(receipt).toBeVisible();
  await expect(receipt).toContainText("₹12,500");
  await expect(receipt).toContainText("Rupees Twelve Thousand Five Hundred only");
  await expect(receipt).toContainText(`Advance. Stay at Snehabandh, Room ${room}, bed A`);
  await expect(receipt).toContainText("not a donation receipt");
  await expect(staff.getByRole("button", { name: "Save as PDF or print" })).toBeVisible();
  await expect(staff.getByRole("heading", { name: "Cancel this receipt" })).toHaveCount(0);
  await expectAccessible(staff);
  const receiptAddress = staff.url();
  const number = (await receipt.getAttribute("aria-label"))?.replace("Receipt ", "") ?? "";

  await staff.getByRole("link", { name: "Open the booking" }).click();
  await expect(staff.getByRole("link", { name: `Open receipt ${number}` })).toBeVisible();
  await staff.getByRole("navigation", { name: "Staff menu" }).getByRole("link", { name: "Payments" }).click();
  await expect(staff.getByRole("heading", { level: 1, name: "Payments" })).toBeVisible();
  await expect(staff.getByRole("link", { name: `Open receipt ${number}` })).toBeVisible();
  await expectAccessible(staff);

  // A super admin cancels the receipt with a reason; it keeps its number.
  await superAdmin.goto(receiptAddress);
  await superAdmin.getByRole("button", { name: "Cancel the receipt" }).click();
  await expect(superAdmin.getByText("Please fill in this field.")).toBeVisible();
  await superAdmin.getByRole("textbox", { name: "Why is it being cancelled?" }).fill("Wrong amount typed");
  await superAdmin.getByRole("button", { name: "Cancel the receipt" }).click();
  await expect(superAdmin.getByText("This receipt was cancelled. Reason: Wrong amount typed")).toBeVisible();
  await expect(superAdmin.getByRole("article", { name: `Receipt ${number}` })).toContainText("CANCELLED");
  await expect(superAdmin.getByRole("link", { name: "Record the payment again" })).toBeVisible();
  await expectAccessible(superAdmin);

  await superAdmin.goto("/en/admin/changes");
  const entries = superAdmin.getByRole("listitem").filter({ hasText: `payment: ${number}` });
  await expect(entries.filter({ hasText: "Added" })).toContainText("Amount (₹): 12500");
  await expect(entries.filter({ hasText: "Status: Issued → Cancelled" })).toHaveCount(1);
  // The booking is named, as elsewhere in the log, but the payment's own
  // details (reference, what it was for, cancel reason) are not copied.
  await expect(entries.filter({ hasText: "Added" })).toContainText(`Booking: ${guest}`);
  await expect(entries.filter({ hasText: /123456789012|Advance|Wrong amount/ })).toHaveCount(0);
});

test("a receipt that does not exist says so", async ({ page }) => {
  await signInAs(page, "staff@example.org");
  await page.goto("/en/admin/payments/not-a-receipt");
  await expect(page.getByText("This receipt could not be found.")).toBeVisible();
  await expectAccessible(page);
});
