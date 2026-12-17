import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Browser, type Page, type TestInfo } from "@playwright/test";

// The staff inbox: enquiries and visit requests sent from the website, with
// call and WhatsApp buttons, notes and status changes. The database is
// imitated by e2e/support/stand-in-inbox.mjs, with the same rules as the real one.

const WCAG_AA = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];

async function expectAccessible(page: Page) {
  // Staff pages stream their tab title in just after the page itself.
  await expect(page).toHaveTitle(/\S/);
  const results = await new AxeBuilder({ page }).withTags(WCAG_AA).analyze();
  expect(results.violations).toEqual([]);
}

/** A separate browser window at this test's phone or desktop size. */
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

test("staff call back an enquiry, add a note and decline it; the change log keeps the reason private", async ({
  browser,
}, testInfo) => {
  const name = `Meera Joshi ${testInfo.project.name}`;
  const visitor = await newPage(browser, testInfo);
  await visitor.goto("/en/enquire");
  await visitor.getByRole("textbox", { name: "Your name" }).fill(name);
  await visitor.getByRole("textbox", { name: "Your phone number" }).fill("98765 43210");
  await visitor.getByRole("radio", { name: "A parent or relative" }).check();
  await visitor.getByRole("radio", { name: /Long stay/ }).check();
  await visitor.getByRole("textbox", { name: /Anything else/ }).fill("My mother needs a ground-floor room.");
  await visitor.getByRole("checkbox", { name: /I agree/ }).check();
  await visitor.getByRole("button", { name: "Send enquiry" }).click();
  await expect(visitor.getByRole("heading", { name: /We have received your enquiry/ })).toBeVisible();

  const staff = await newPage(browser, testInfo);
  await signInAs(staff, "staff@example.org");
  await expect(staff.getByRole("region", { name: "Waiting for you" })).toContainText(/new enquir/);
  await staff.getByRole("link", { name: "Open the inbox" }).click();
  await expect(staff.getByRole("heading", { level: 1, name: "Inbox" })).toBeVisible();
  await expectAccessible(staff);

  await staff.getByRole("link", { name: `Open enquiry from ${name}` }).click();
  await expect(staff.getByRole("heading", { level: 1, name: `Enquiry from ${name}` })).toBeVisible();
  await expect(staff.getByRole("link", { name: "Call 98765 43210" })).toHaveAttribute("href", "tel:+919876543210");
  await expect(staff.getByRole("link", { name: `WhatsApp ${name}` })).toHaveAttribute("href", "https://wa.me/919876543210");
  await expect(staff.getByText("My mother needs a ground-floor room.")).toBeVisible();
  await expect(staff.getByText("No notes yet.")).toBeVisible();
  await expectAccessible(staff);

  // A blank note is explained; a real one is saved with who wrote it.
  await staff.getByRole("button", { name: "Save note" }).click();
  await expect(staff.getByText("Please fill in this field.")).toBeVisible();
  await staff.getByRole("textbox", { name: "Add a note" }).fill("Called back. Ground floor is full until March.");
  await staff.getByRole("button", { name: "Save note" }).click();
  await expect(staff.getByRole("status")).toHaveText("Note saved.");
  const note = staff.getByRole("listitem").filter({ hasText: "Ground floor is full until March." });
  await expect(note).toContainText("staff@example.org");

  await staff.getByRole("button", { name: "Mark as reviewed" }).click();
  await expect(staff.getByText("Status: Reviewed")).toBeVisible();
  await staff.getByRole("textbox", { name: /Reason for declining/ }).fill("No ground-floor room free");
  await staff.getByRole("button", { name: "Decline" }).click();
  await expect(staff.getByText("Status: Declined")).toBeVisible();
  await expect(staff.getByText("No ground-floor room free")).toBeVisible();
  await expect(staff.getByRole("button", { name: "Reopen" })).toBeVisible();
  await expectAccessible(staff);

  // Finished enquiries leave the "needs attention" list but are kept.
  await staff.getByRole("link", { name: "Back to inbox" }).click();
  await expect(staff.getByRole("link", { name: `Open enquiry from ${name}` })).toHaveCount(0);
  await staff.getByRole("link", { name: "Show everything" }).click();
  await expect(staff.getByRole("listitem").filter({ hasText: name })).toContainText("Declined");

  const superAdmin = await newPage(browser, testInfo);
  await signInAs(superAdmin, "super@example.org");
  await superAdmin.goto("/en/admin/changes");
  const entries = superAdmin.getByRole("listitem").filter({ hasText: `Changed enquiry: ${name}` });
  await expect(entries.filter({ hasText: "Status: Reviewed → Declined" })).toContainText(
    "Reason for declining: changed (personal details not shown)",
  );
  await expect(superAdmin.getByText("No ground-floor room free")).toHaveCount(0);
});

test("staff confirm a visit request and mark it visited", async ({ browser }, testInfo) => {
  const name = `Vikram Desai ${testInfo.project.name}`;
  const day = new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString().slice(0, 10);
  const visitor = await newPage(browser, testInfo);
  await visitor.goto("/en/visit");
  await visitor.getByRole("textbox", { name: "Your name" }).fill(name);
  await visitor.getByRole("textbox", { name: "Your phone number" }).fill("+44 20 7946 0958");
  await visitor.getByLabel("Which day would you like to visit?").fill(day);
  await visitor.getByRole("radio", { name: "Morning" }).check();
  await visitor.getByRole("spinbutton", { name: "How many people will come?" }).fill("2");
  await visitor.getByRole("checkbox", { name: /I agree/ }).check();
  await visitor.getByRole("button", { name: "Request a visit" }).click();
  await expect(visitor.getByRole("heading", { name: /We have received your visit request/ })).toBeVisible();

  const staff = await newPage(browser, testInfo);
  await signInAs(staff, "staff@example.org");
  await staff.getByRole("navigation", { name: "Staff menu" }).getByRole("link", { name: "Inbox" }).click();
  await staff.getByRole("link", { name: `Open visit request from ${name}` }).click();
  await expect(staff.getByRole("heading", { level: 1, name: `Visit request from ${name}` })).toBeVisible();
  await expect(staff.getByRole("link", { name: "Call +44 20 7946 0958" })).toHaveAttribute("href", "tel:+442079460958");
  await expect(staff.getByText("Morning", { exact: true })).toBeVisible();

  await staff.getByRole("button", { name: "Mark as confirmed" }).click();
  await expect(staff.getByText("Status: Confirmed")).toBeVisible();
  await staff.getByRole("button", { name: "Mark as visited" }).click();
  await expect(staff.getByText("Status: Visited")).toBeVisible();
  await expectAccessible(staff);
});

test("an address for an enquiry that does not exist says so plainly", async ({ page }) => {
  await signInAs(page, "staff@example.org");
  await page.goto("/en/admin/inbox/enquiries/not-a-real-id");
  await expect(page.getByText("This enquiry, visit request or volunteer sign-up could not be found.")).toBeVisible();
});
