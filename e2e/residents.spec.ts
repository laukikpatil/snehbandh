import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Browser, type Page, type TestInfo } from "@playwright/test";

// Residents: from a booking to a resident record with consent, emergency
// contacts and the stay, and the care staff mark on the Staff screen. The
// database is imitated by e2e/support/stand-in-residents.mjs.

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

test("staff add resident details with consent, emergency contacts and the stay; the change log keeps them private", async ({
  browser,
}, testInfo) => {
  const room = `R-${testInfo.project.name}`;
  const guest = `Shanta Joshi ${testInfo.project.name}`;

  const superAdmin = await newPage(browser, testInfo);
  await signInAs(superAdmin, "super@example.org");
  await superAdmin.goto("/en/admin/rooms/types/new");
  await superAdmin.getByRole("textbox", { name: "Name" }).fill(`Resident single ${testInfo.project.name}`);
  await superAdmin.getByRole("button", { name: "Save room type" }).click();
  await superAdmin.getByRole("link", { name: "Add a room", exact: true }).click();
  await superAdmin.getByRole("textbox", { name: "Room number or name" }).fill(room);
  await superAdmin.getByRole("radio", { name: `Resident single ${testInfo.project.name}` }).check();
  await superAdmin.getByRole("group", { name: "Number of beds" }).getByRole("radio", { name: "1" }).check();
  await superAdmin.getByRole("button", { name: "Save room" }).click();
  await expect(superAdmin.getByRole("listitem").filter({ hasText: `Room ${room}` })).toBeVisible();

  // A booking arriving today.
  const staff = await newPage(browser, testInfo);
  await signInAs(staff, "staff@example.org");
  const dates = new URLSearchParams({ stayLength: "long", arrival: inIndia(0), departure: "" });
  await staff.goto(`/en/admin/bookings/new?${dates}`);
  await staff.getByRole("radio", { name: new RegExp(`Room ${room}, bed A`) }).check();
  await staff.getByRole("textbox", { name: "Guest's name" }).fill(guest);
  await staff.getByRole("textbox", { name: "Phone number for this stay" }).fill("98765 43210");
  await staff.getByRole("button", { name: "Save booking" }).click();
  await expect(staff.getByRole("heading", { level: 1, name: `Booking for ${guest}` })).toBeVisible();
  await expect(staff.getByText("No resident record yet.", { exact: false })).toBeVisible();

  // Add resident details: name and phone come from the booking; consent is needed.
  await staff.getByRole("link", { name: "Add resident details" }).click();
  await expect(staff.getByRole("heading", { level: 1, name: "Add resident details" })).toBeVisible();
  await expect(staff.getByRole("textbox", { name: "Full name" })).toHaveValue(guest);
  await expectAccessible(staff);
  await staff.getByRole("radio", { name: "Aadhaar" }).check();
  await staff.getByRole("textbox", { name: /Last 4 characters/ }).fill("1234 5678 9012");
  await staff.getByRole("button", { name: "Save resident" }).click();
  const problems = staff.getByRole("alert").filter({ hasText: "Please check the following" });
  await expect(problems).toContainText("Please enter exactly 4 letters or numbers");
  await expect(problems).toContainText("Please read the words to the resident");
  await expect(staff.getByRole("textbox", { name: "Full name" })).toHaveValue(guest);
  await expectAccessible(staff);
  await staff.getByRole("textbox", { name: /Last 4 characters/ }).fill("9012");
  await staff.getByRole("checkbox", { name: /has read or heard these words and agrees/ }).check();
  await staff.getByRole("button", { name: "Save resident" }).click();

  // The resident page: no contact yet, details, the stay.
  await expect(staff.getByRole("heading", { level: 1, name: guest })).toBeVisible();
  await expect(staff.getByText("No emergency contact yet. Please add one.")).toBeVisible();
  await expect(staff.getByText("Aadhaar ending 9012")).toBeVisible();
  await expect(staff.getByText(/Agreed on .* recorded by staff@example.org/)).toBeVisible();
  await expect(staff.getByRole("link", { name: /Open booking:/ })).toBeVisible();
  await expectAccessible(staff);

  await staff.getByRole("link", { name: "Add an emergency contact" }).click();
  await staff.getByRole("textbox", { name: "Name" }).fill("Ravi Joshi");
  await staff.getByRole("textbox", { name: "Relationship" }).fill("Son");
  await staff.getByRole("textbox", { name: "Phone number" }).fill("91234 56789");
  await staff.getByRole("button", { name: "Save contact" }).click();
  await expect(staff.getByRole("status")).toHaveText("Saved.");
  await expect(staff.getByRole("link", { name: "Call Ravi Joshi (Son)" })).toHaveAttribute("href", "tel:+919123456789");
  await expectAccessible(staff);

  // Listed under "Coming soon" until checked in, then "Staying now".
  await staff.getByRole("navigation", { name: "Staff menu" }).getByRole("link", { name: "Residents" }).click();
  await expect(staff.getByRole("region", { name: "Coming soon" })).toContainText(guest);
  await expectAccessible(staff);
  await staff.getByRole("region", { name: "Coming soon" }).getByRole("link", { name: `Open the record for ${guest}` }).click();
  await staff.getByRole("link", { name: /Open booking:/ }).click();
  await staff.getByRole("button", { name: "Check in" }).click();
  await expect(staff.getByText("Status: Checked in")).toBeVisible();
  await expect(staff.getByRole("link", { name: "Open the resident record" })).toBeVisible();
  await staff.goto("/en/admin/residents");
  await expect(staff.getByRole("region", { name: "Staying now" })).toContainText(`Room ${room}, bed A`);

  // The change log says what changed, never the details themselves.
  await superAdmin.goto("/en/admin/changes");
  const entries = superAdmin.getByRole("listitem").filter({ hasText: /resident|emergency contact/ });
  await expect(entries.first()).toBeVisible();
  for (const secret of ["9012", "Ravi", "91234", "I agree"]) {
    await expect(entries.filter({ hasText: secret })).toHaveCount(0);
  }
});

test("a super admin marks a staff member as care staff", async ({ page }) => {
  await signInAs(page, "super@example.org");
  await page.goto("/en/admin/staff");
  const card = page.getByRole("listitem").filter({ hasText: "staff@example.org" });
  await card.getByRole("button", { name: "Make care staff" }).click();
  await expect(card).toContainText("Care staff: can see residents' health notes");
  await expectAccessible(page);
  await card.getByRole("button", { name: "Stop being care staff" }).click();
  await expect(card.getByRole("button", { name: "Make care staff" })).toBeVisible();
});

test("a resident that does not exist says so", async ({ page }) => {
  await signInAs(page, "staff@example.org");
  await page.goto("/en/admin/residents/not-a-resident");
  await expect(page.getByText("This resident could not be found.")).toBeVisible();
  await page.goto("/en/admin/residents");
  await expect(page.getByRole("heading", { level: 1, name: "Residents" })).toBeVisible();
  await expectAccessible(page);
});
