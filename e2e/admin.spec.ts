import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

// Staff sign-in and the super admin's staff screens. Google and Supabase are
// imitated by e2e/support/stand-in-auth.mjs: its "Choose an account" page
// offers super@example.org (super admin), staff@example.org (staff),
// carer@example.org (care staff) and stranger@example.org (not on the staff
// list).

const WCAG_AA = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];

async function expectAccessible(page: Page) {
  // Staff pages stream their tab title in just after the page itself.
  await expect(page).toHaveTitle(/\S/);
  const results = await new AxeBuilder({ page }).withTags(WCAG_AA).analyze();
  expect(results.violations).toEqual([]);
}

/** The message box. (Next.js adds an empty alert of its own for page changes.) */
function alertBox(page: Page) {
  return page.getByRole("alert").filter({ hasText: /\S/ });
}

async function signInAs(page: Page, email: string) {
  await page.goto("/en/admin/sign-in");
  await page.getByRole("button", { name: "Sign in with Google" }).click();
  await page.getByRole("link", { name: email }).click();
}

test.describe("Staff sign-in", () => {
  test("the staff screens ask visitors to sign in first", async ({ page }) => {
    await page.goto("/en/admin");
    await expect(page).toHaveURL(/\/en\/admin\/sign-in$/);
    await expect(page.getByRole("heading", { level: 1, name: "Staff sign-in" })).toBeVisible();
    await expectAccessible(page);
  });

  test("staff screens are hidden from search engines", async ({ page }) => {
    await page.goto("/en/admin/sign-in");
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  });

  test("a staff member signs in with Google, lands on Today, and can sign out", async ({ page }) => {
    await signInAs(page, "staff@example.org");
    await expect(page).toHaveURL(/\/en\/admin$/);
    await expect(page.getByRole("heading", { level: 1, name: "Today" })).toBeVisible();
    await expect(page.getByText("Namaste, Sanjay Staff.")).toBeVisible();
    // Ordinary staff do not see the super admin's screens in the menu.
    const menu = page.getByRole("navigation", { name: "Staff menu" });
    await expect(menu.getByRole("link", { name: "Today" })).toHaveAttribute("aria-current", "page");
    await expect(menu.getByRole("link", { name: "Staff" })).toHaveCount(0);
    await expectAccessible(page);

    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page.getByRole("status")).toHaveText("You have signed out.");
    await page.goto("/en/admin");
    await expect(page).toHaveURL(/\/en\/admin\/sign-in$/);
  });

  test("a Google account that is not on the staff list is turned away, in plain words", async ({ page }) => {
    await signInAs(page, "stranger@example.org");
    await expect(page).toHaveURL(/\/en\/admin\/sign-in\?problem=refused$/);
    await expect(alertBox(page)).toContainText("not on the Snehabandh staff list");
    await expect(page.getByRole("button", { name: "Sign in with Google" })).toBeVisible();
    await expectAccessible(page);
  });

  test("ordinary staff who open the staff list by address are told it is for super admins", async ({ page }) => {
    await signInAs(page, "staff@example.org");
    await page.goto("/en/admin/staff");
    await expect(page.getByText("Only super admins can manage staff.")).toBeVisible();
    await page.goto("/en/admin/changes");
    await expect(page.getByText("Only super admins can read the change log.")).toBeVisible();
  });
});

test.describe("Managing staff (super admin)", () => {
  test("a super admin adds a staff member, changes their role, and sees it all in the change log", async ({
    page,
  }, testInfo) => {
    const name = `Asha ${testInfo.project.name}`;
    const email = `asha.${testInfo.project.name}@gmail.com`;

    await signInAs(page, "super@example.org");
    await page.getByRole("navigation", { name: "Staff menu" }).getByRole("link", { name: "Staff" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Staff" })).toBeVisible();
    await expectAccessible(page);
    // No buttons on your own card, so nobody locks themselves out by accident.
    await expect(page.getByRole("listitem").filter({ hasText: "super@example.org" }).getByRole("button")).toHaveCount(0);

    await page.getByRole("textbox", { name: "Name" }).fill(name);
    await page.getByRole("textbox", { name: "Gmail address" }).fill(` ${email.toUpperCase()} `);
    await page.getByRole("button", { name: "Add staff member" }).click();
    await expect(page.getByRole("status")).toHaveText(`${name} has been added. Until the website has its own domain, also add their Gmail address in Google Cloud (Google Auth Platform → Audience → Test users), then they can sign in.`);

    const card = page.getByRole("listitem").filter({ hasText: email });
    await expect(card).toContainText("Staff");
    await card.getByRole("button", { name: "Make super admin" }).click();
    await expect(card.getByRole("button", { name: "Make staff" })).toBeVisible();
    await card.getByRole("button", { name: "Remove access" }).click();
    await expect(card).toContainText("Cannot sign in");
    await expect(card.getByRole("button", { name: "Give access back" })).toBeVisible();

    await page.getByRole("link", { name: "Change log" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Change log" })).toBeVisible();
    const entries = page.getByRole("listitem").filter({ hasText: `staff member: ${name}` });
    await expect(entries.filter({ hasText: "Added" })).toContainText("Role: Staff");
    await expect(entries.filter({ hasText: "Role: Staff → Super admin" })).toContainText("by super@example.org");
    await expect(entries.filter({ hasText: "Access: Can sign in → Cannot sign in" })).toHaveCount(1);
    await expectAccessible(page);
  });

  test("the add form explains mistakes and keeps what was typed", async ({ page }) => {
    await signInAs(page, "super@example.org");
    await page.goto("/en/admin/staff");
    await page.getByRole("textbox", { name: "Name" }).fill("Ravi");
    await page.getByRole("textbox", { name: "Gmail address" }).fill("ravi.gmail.com");
    await page.getByRole("button", { name: "Add staff member" }).click();
    await expect(alertBox(page)).toContainText("Please enter an email address, for example name@gmail.com.");
    await expect(page.getByRole("textbox", { name: "Name" })).toHaveValue("Ravi");

    await page.getByRole("textbox", { name: "Gmail address" }).fill("staff@example.org");
    await page.getByRole("button", { name: "Add staff member" }).click();
    await expect(alertBox(page)).toHaveText("This email address is already on the staff list.");
    await expectAccessible(page);
  });
});

test("staff find short step-by-step help from the staff menu", async ({ page }) => {
  await signInAs(page, "staff@example.org");
  await page.getByRole("navigation", { name: "Staff menu" }).getByRole("link", { name: "Help" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Help for staff" })).toBeVisible();
  await page.getByRole("navigation", { name: "Topics" }).getByRole("link", { name: "Change dates or cancel a booking" }).click();
  await expect(page).toHaveURL(/#dates$/);
  const topic = page.getByRole("region", { name: "Change dates or cancel a booking" });
  await expect(topic.getByRole("listitem").first()).toContainText("Change dates");
  const photos = page.getByRole("region", { name: "Add an event or its photographs" });
  await expect(photos).toContainText("Only show residents' or visitors' faces if they have agreed.");
  await expect(page.getByRole("region", { name: "Answer a volunteer sign-up" })).toContainText("Mark as active volunteer");
  await expect(page).toHaveTitle(/\S/);
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  expect(results.violations).toEqual([]);
});
