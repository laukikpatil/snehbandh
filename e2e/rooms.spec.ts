import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

// Rooms, beds and prices on the staff screens, and the public Rooms page and
// enquiry form that read them. The database is imitated by
// e2e/support/stand-in-rooms.mjs, with the same rules as the real one.

const WCAG_AA = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];

async function expectAccessible(page: Page) {
  // Staff pages stream their tab title in just after the page itself.
  await expect(page).toHaveTitle(/\S/);
  const results = await new AxeBuilder({ page }).withTags(WCAG_AA).analyze();
  expect(results.violations).toEqual([]);
}

function alertBox(page: Page) {
  return page.getByRole("alert").filter({ hasText: /\S/ });
}

async function signInAs(page: Page, email: string) {
  await page.goto("/en/admin/sign-in");
  await page.getByRole("button", { name: "Sign in with Google" }).click();
  await page.getByRole("link", { name: email }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Today" })).toBeVisible();
}

test("a super admin adds a room type and a room; visitors see the price; staff mark the room under maintenance", async ({
  browser,
}, testInfo) => {
  // Each person gets their own browser window, at this test's phone or desktop size.
  const { baseURL, viewport, isMobile, hasTouch, userAgent, deviceScaleFactor } = testInfo.project.use;
  const newPage = async () =>
    (await browser.newContext({ baseURL, viewport, isMobile, hasTouch, userAgent, deviceScaleFactor })).newPage();
  const typeName = `Garden twin ${testInfo.project.name}`;
  const roomLabel = `G-${testInfo.project.name}`.slice(0, 20);

  const superAdmin = await newPage();
  await signInAs(superAdmin, "super@example.org");
  await superAdmin.getByRole("navigation", { name: "Staff menu" }).getByRole("link", { name: "Rooms" }).click();
  await expect(superAdmin.getByRole("heading", { level: 1, name: "Rooms" })).toBeVisible();
  await expectAccessible(superAdmin);

  await superAdmin.getByRole("link", { name: "Add a room type" }).click();
  await expect(superAdmin.getByRole("heading", { level: 1, name: "Add a room type" })).toBeVisible();
  await superAdmin.getByRole("textbox", { name: "Name" }).fill(typeName);
  await superAdmin.getByRole("textbox", { name: "Description" }).fill("Two beds and a window onto the garden.");
  await superAdmin.getByRole("textbox", { name: "From price per day (₹)" }).fill("1,450");
  await expectAccessible(superAdmin);
  await superAdmin.getByRole("button", { name: "Save room type" }).click();
  await expect(superAdmin.getByRole("status")).toHaveText("Saved.");
  const typeCard = superAdmin.getByRole("listitem").filter({ hasText: typeName });
  await expect(typeCard).toContainText("₹1,450");
  await expect(typeCard).toContainText("Not set");

  // Visitors see it straight away, on the Rooms page and in the enquiry form.
  const visitor = await newPage();
  await visitor.goto("/en/rooms");
  const publicCard = visitor.getByRole("listitem").filter({ hasText: typeName });
  await expect(publicCard).toContainText("Two beds and a window onto the garden.");
  await expect(publicCard).toContainText("₹1,450");
  await expectAccessible(visitor);
  await visitor.goto("/en/enquire");
  await expect(visitor.getByRole("radio", { name: typeName })).toBeVisible();

  await superAdmin.getByRole("link", { name: "Add a room", exact: true }).click();
  await superAdmin.getByRole("textbox", { name: "Room number or name" }).fill(roomLabel);
  await superAdmin.getByRole("radio", { name: typeName }).check();
  await superAdmin.getByRole("group", { name: "Number of beds" }).getByRole("radio", { name: "2" }).check();
  await expectAccessible(superAdmin);
  await superAdmin.getByRole("button", { name: "Save room" }).click();
  const roomCard = superAdmin.getByRole("listitem").filter({ hasText: `Room ${roomLabel}` });
  await expect(roomCard).toContainText(`${typeName} · 2 beds`);
  await expect(roomCard).toContainText("Beds: A, B");
  await expect(roomCard).toContainText("Available");

  // Ordinary staff can mark the room under maintenance, but not change it.
  const staff = await newPage();
  await signInAs(staff, "staff@example.org");
  await staff.goto("/en/admin/rooms");
  await expect(staff.getByRole("link", { name: "Add a room", exact: true })).toHaveCount(0);
  await expect(staff.getByRole("link", { name: /^Change / })).toHaveCount(0);
  const staffCard = staff.getByRole("listitem").filter({ hasText: `Room ${roomLabel}` });
  await staffCard.getByRole("button", { name: "Mark as under maintenance" }).click();
  await expect(staffCard).toContainText("Under maintenance");
  await expect(staffCard.getByRole("button", { name: "Mark as available" })).toBeVisible();
  await expectAccessible(staff);
  await staff.goto("/en/admin/rooms/new");
  await expect(staff.getByText("Only super admins can add or change rooms and room types.")).toBeVisible();

  // The super admin lowers the beds to 1; the change log shows who did what.
  await superAdmin.goto("/en/admin/rooms");
  await superAdmin.getByRole("link", { name: `Change Room ${roomLabel}` }).click();
  await superAdmin.getByRole("group", { name: "Number of beds" }).getByRole("radio", { name: "1" }).check();
  await superAdmin.getByRole("button", { name: "Save room" }).click();
  await expect(superAdmin.getByRole("listitem").filter({ hasText: `Room ${roomLabel}` })).toContainText("1 bed");

  await superAdmin.getByRole("link", { name: "Change log" }).click();
  await expect(superAdmin.getByRole("listitem").filter({ hasText: `Added room type: ${typeName}` })).toContainText(
    "From, per day: 1450",
  );
  await expect(
    superAdmin.getByRole("listitem").filter({ hasText: `Changed room: Room ${roomLabel}` }).filter({ hasText: "by staff@example.org" }),
  ).toContainText("Status: Available → Under maintenance");
  await expect(
    superAdmin.getByRole("listitem").filter({ hasText: `Changed bed: Room ${roomLabel}, bed B` }),
  ).toContainText("In use: Yes → No");
  await expectAccessible(superAdmin);
});

test("the room type form explains mistakes and keeps what was typed", async ({ page }) => {
  await signInAs(page, "super@example.org");
  await page.goto("/en/admin/rooms/types/new");
  await page.getByRole("textbox", { name: "Name" }).fill("Deluxe");
  await page.getByRole("textbox", { name: "From price per day (₹)" }).fill("12.50");
  await page.getByRole("button", { name: "Save room type" }).click();
  await expect(alertBox(page)).toContainText("Please enter whole rupees using numbers only, for example 1,200.");
  await expect(page.getByRole("textbox", { name: "Name" })).toHaveValue("Deluxe");
  await expect(page.getByRole("textbox", { name: "From price per day (₹)" })).toHaveValue("12.50");
  await expectAccessible(page);
});
