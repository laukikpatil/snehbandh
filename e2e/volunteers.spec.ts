import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Browser, type Page, type TestInfo } from "@playwright/test";

// A visitor offers to volunteer; staff find the sign-up in the Inbox, call
// back, add a note and mark what happened. The database is imitated by
// e2e/support/stand-in-inbox.mjs, with the same rules as the real one.

const WCAG_AA = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];

async function expectAccessible(page: Page) {
  await expect(page).toHaveTitle(/\S/);
  const results = await new AxeBuilder({ page }).withTags(WCAG_AA).analyze();
  expect(results.violations).toEqual([]);
}

async function newPage(browser: Browser, testInfo: TestInfo): Promise<Page> {
  const { baseURL, viewport, isMobile, hasTouch, userAgent, deviceScaleFactor } = testInfo.project.use;
  return (await browser.newContext({ baseURL, viewport, isMobile, hasTouch, userAgent, deviceScaleFactor })).newPage();
}

test("a visitor offers to volunteer and staff follow it up in the Inbox", async ({ browser }, testInfo) => {
  const name = `Rohan Kulkarni ${testInfo.project.name}`;
  const visitor = await newPage(browser, testInfo);
  await visitor.goto("/en/volunteer");
  await expect(visitor.getByRole("heading", { level: 1, name: "Volunteer with us" })).toBeVisible();
  await expectAccessible(visitor);

  // Sending an empty form explains each problem and keeps the page usable.
  await visitor.getByRole("button", { name: "Send" }).click();
  const summary = visitor.getByRole("alert").filter({ hasText: /\S/ });
  await expect(summary).toContainText("Please tick at least one way you would like to help.");
  await expect(summary).toContainText("so that we can contact you about volunteering");
  await expectAccessible(visitor);

  await visitor.getByRole("textbox", { name: "Your name" }).fill(name);
  await visitor.getByRole("textbox", { name: "Your phone number" }).fill("98765 11111");
  await visitor.getByRole("textbox", { name: /Your email address/ }).fill("not an email");
  await visitor.getByRole("checkbox", { name: "Outings and walks" }).check();
  await visitor.getByRole("checkbox", { name: "Driving" }).check();
  await visitor.getByRole("textbox", { name: "When are you free?" }).fill("Saturday mornings");
  await visitor.getByRole("checkbox", { name: /I agree/ }).check();
  await visitor.getByRole("button", { name: "Send" }).click();
  await expect(summary).toContainText("Please enter an email address");
  // What was typed and ticked is kept.
  await expect(visitor.getByRole("checkbox", { name: "Driving" })).toBeChecked();
  await expect(visitor.getByRole("textbox", { name: "When are you free?" })).toHaveValue("Saturday mornings");

  await visitor.getByRole("textbox", { name: /Your email address/ }).fill("rohan@example.org");
  await visitor.getByRole("checkbox", { name: /I agree/ }).check();
  await visitor.getByRole("button", { name: "Send" }).click();
  await expect(visitor.getByRole("heading", { name: "Thank you for offering to help." })).toBeVisible();
  await expectAccessible(visitor);

  const staff = await newPage(browser, testInfo);
  await staff.goto("/en/admin/sign-in");
  await staff.getByRole("button", { name: "Sign in with Google" }).click();
  await staff.getByRole("link", { name: "staff@example.org" }).click();
  await expect(staff.getByRole("region", { name: "Waiting for you" })).toContainText(/new volunteer sign-up/);
  await staff.getByRole("link", { name: "Open the inbox" }).click();
  const signUps = staff.getByRole("region", { name: "Volunteer sign-ups" });
  await expect(signUps).toContainText("Would like to help with: Outings and walks, Driving");
  await signUps.getByRole("link", { name: `Open volunteer sign-up from ${name}` }).click();

  await expect(staff.getByRole("heading", { level: 1, name: `Volunteer sign-up from ${name}` })).toBeVisible();
  await expect(staff.getByRole("link", { name: "Call 98765 11111" })).toHaveAttribute("href", "tel:+919876511111");
  await expect(staff.getByText("rohan@example.org")).toBeVisible();
  await expect(staff.getByText("Saturday mornings")).toBeVisible();
  await expectAccessible(staff);

  await staff.getByRole("textbox", { name: "Add a note" }).fill("Called. Will join the Sunday outing.");
  await staff.getByRole("button", { name: "Save note" }).click();
  await expect(staff.getByRole("status")).toHaveText("Note saved.");
  await staff.getByRole("button", { name: "Mark as contacted" }).click();
  await expect(staff.getByText("Status: Contacted")).toBeVisible();
  await staff.getByRole("button", { name: "Mark as active volunteer" }).click();
  await expect(staff.getByText("Status: Active volunteer")).toBeVisible();
  await expect(staff.getByRole("button", { name: "Reopen" })).toBeVisible();
  await expectAccessible(staff);

  // Active volunteers leave the "needs attention" list but are kept.
  await staff.getByRole("link", { name: "Back to inbox" }).click();
  await expect(staff.getByRole("link", { name: `Open volunteer sign-up from ${name}` })).toHaveCount(0);
  await staff.getByRole("link", { name: "Show everything" }).click();
  await expect(staff.getByRole("link", { name: `Open volunteer sign-up from ${name}` })).toBeVisible();
});
