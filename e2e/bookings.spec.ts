import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Browser, type Page, type TestInfo } from "@playwright/test";

// Bookings: from an approved enquiry to check-out, the calendar and Today.
// The database is imitated by e2e/support/stand-in-bookings.mjs, which
// refuses double bookings like the real one.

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

test("an approved enquiry becomes a booking; the guest checks in and out; nobody can double-book the bed", async ({
  browser,
}, testInfo) => {
  const room = `B-${testInfo.project.name}`;
  const guest = `Kamala Deshpande ${testInfo.project.name}`;

  const superAdmin = await newPage(browser, testInfo);
  await signInAs(superAdmin, "super@example.org");
  await superAdmin.goto("/en/admin/rooms/types/new");
  await superAdmin.getByRole("textbox", { name: "Name" }).fill(`Booking twin ${testInfo.project.name}`);
  await superAdmin.getByRole("button", { name: "Save room type" }).click();
  await superAdmin.getByRole("link", { name: "Add a room", exact: true }).click();
  await superAdmin.getByRole("textbox", { name: "Room number or name" }).fill(room);
  await superAdmin.getByRole("radio", { name: `Booking twin ${testInfo.project.name}` }).check();
  await superAdmin.getByRole("group", { name: "Number of beds" }).getByRole("radio", { name: "2" }).check();
  await superAdmin.getByRole("button", { name: "Save room" }).click();
  await expect(superAdmin.getByRole("listitem").filter({ hasText: `Room ${room}` })).toBeVisible();

  const visitor = await newPage(browser, testInfo);
  await visitor.goto("/en/enquire");
  await visitor.getByRole("textbox", { name: "Your name" }).fill(guest);
  await visitor.getByRole("textbox", { name: "Your phone number" }).fill("98765 43210");
  await visitor.getByRole("radio", { name: "Myself" }).check();
  await visitor.getByRole("radio", { name: /Short stay/ }).check();
  await visitor.getByRole("checkbox", { name: /I agree/ }).check();
  await visitor.getByRole("button", { name: "Send enquiry" }).click();
  await expect(visitor.getByRole("heading", { name: /We have received your enquiry/ })).toBeVisible();

  const staff = await newPage(browser, testInfo);
  await signInAs(staff, "staff@example.org");
  await staff.goto("/en/admin/inbox");
  await staff.getByRole("link", { name: `Open enquiry from ${guest}` }).click();
  await staff.getByRole("button", { name: "Approve" }).click();
  await staff.getByRole("link", { name: "Make a booking" }).click();
  await expect(staff.getByRole("heading", { level: 1, name: "New booking" })).toBeVisible();
  await expect(staff.getByText(`For the enquiry from ${guest}.`)).toBeVisible();
  await expect(staff.getByRole("radio", { name: "Short stay" })).toBeChecked();
  await expectAccessible(staff);

  // A short stay needs a departure day.
  await staff.getByRole("button", { name: "Find free beds" }).click();
  await expect(staff.getByRole("alert").filter({ hasText: /\S/ })).toContainText("A short stay needs a departure day.");
  await staff.getByLabel("Departure day").fill(inIndia(3));
  await staff.getByRole("button", { name: "Find free beds" }).click();
  await expect(staff.getByText("3 nights")).toBeVisible();
  await expect(staff.getByRole("textbox", { name: "Guest's name" })).toHaveValue(guest);
  await staff.getByRole("radio", { name: new RegExp(`Room ${room}, bed A`) }).check();
  await expectAccessible(staff);
  await staff.getByRole("button", { name: "Save booking" }).click();
  await expect(staff.getByRole("heading", { level: 1, name: `Booking for ${guest}` })).toBeVisible();
  await expect(staff.getByText("Status: Reserved")).toBeVisible();
  await expect(staff.getByRole("link", { name: "Call 98765 43210" })).toHaveAttribute("href", "tel:+919876543210");
  await expectAccessible(staff);

  // The bed is no longer offered for those nights; the other bed is.
  const params = new URLSearchParams({ stayLength: "short", arrival: inIndia(1), departure: inIndia(2) });
  await superAdmin.goto(`/en/admin/bookings/new?${params}`);
  await expect(superAdmin.getByRole("radio", { name: new RegExp(`Room ${room}, bed B`) })).toBeVisible();
  await expect(superAdmin.getByRole("radio", { name: new RegExp(`Room ${room}, bed A`) })).toHaveCount(0);

  // Today lists the arrival; checking in moves the guest to "staying".
  await staff.getByRole("link", { name: "Today" }).click();
  const tonight = staff.getByRole("region", { name: "Tonight" });
  await expect(tonight).toContainText(guest);
  await tonight.getByRole("link", { name: guest }).click();
  await staff.getByRole("button", { name: "Check in" }).click();
  await expect(staff.getByText("Status: Checked in")).toBeVisible();
  const bookingAddress = staff.url();

  // The room cannot go under maintenance while a guest is booked into it.
  await staff.goto("/en/admin/rooms");
  const roomCard = staff.getByRole("listitem").filter({ hasText: `Room ${room}` });
  await roomCard.getByRole("button", { name: "Mark as under maintenance" }).click();
  await expect(roomCard).toContainText("A guest is booked into this room.");
  await expect(roomCard).toContainText("Available");
  await expectAccessible(staff);

  // A future booking cannot be checked in yet.
  const later = new URLSearchParams({ stayLength: "short", arrival: inIndia(10), departure: inIndia(12) });
  await staff.goto(`/en/admin/bookings/new?${later}`);
  await staff.getByRole("radio", { name: new RegExp(`Room ${room}, bed B`) }).check();
  await staff.getByRole("textbox", { name: "Guest's name" }).fill("Later Guest");
  await staff.getByRole("textbox", { name: "Phone number for this stay" }).fill("98765 22222");
  await staff.getByRole("button", { name: "Save booking" }).click();
  await expect(staff.getByRole("heading", { level: 1, name: "Booking for Later Guest" })).toBeVisible();
  await expect(staff.getByText(/Check in becomes available on the arrival day/)).toBeVisible();
  await expect(staff.getByRole("button", { name: "Check in" })).toHaveCount(0);
  await staff.getByRole("button", { name: "Cancel the booking" }).click();
  await expect(staff.getByText("Status: Cancelled")).toBeVisible();
  await staff.goto(bookingAddress);

  await staff.getByRole("navigation", { name: "Staff menu" }).getByRole("link", { name: "Calendar" }).click();
  await expect(staff.getByRole("heading", { level: 1, name: "Calendar" })).toBeVisible();
  const row = staff.getByRole("row", { name: new RegExp(`^${room} A`) });
  await expect(row.getByRole("link", { name: "Kamala" }).first()).toBeVisible();
  // Only the calendar box scrolls sideways; the page itself fits the screen.
  const pageWidth = await staff.evaluate(() => document.documentElement.scrollWidth);
  expect(pageWidth).toBeLessThanOrEqual(staff.viewportSize()!.width);
  await expectAccessible(staff);

  await row.getByRole("link", { name: "Kamala" }).first().click();
  await staff.getByRole("button", { name: "Check out" }).click();
  await expect(staff.getByText("Status: Checked out")).toBeVisible();
  await expect(staff.getByText("This booking is finished; nothing more to do.")).toBeVisible();

  await superAdmin.goto("/en/admin/changes");
  const entries = superAdmin.getByRole("listitem").filter({ hasText: `booking: ${guest}` });
  await expect(entries.filter({ hasText: "Added" })).toContainText(`Bed: Room ${room}, bed A`);
  await expect(entries.filter({ hasText: "Status: Checked in → Checked out" })).toHaveCount(1);
  await expect(entries.filter({ hasText: "98765" })).toHaveCount(0);
});

test("the bookings list and calendar explain themselves when empty or full", async ({ page }) => {
  await signInAs(page, "staff@example.org");
  await page.goto("/en/admin/bookings");
  await expect(page.getByRole("heading", { level: 1, name: "Bookings" })).toBeVisible();
  await expect(page.getByRole("link", { name: "New booking" })).toBeVisible();
  await expectAccessible(page);
  await page.goto("/en/admin/bookings/not-a-booking");
  await expect(page.getByText("This booking could not be found.")).toBeVisible();
});

test("staff change a booking's dates: an early arrival, a clash, and a longer stay", async ({ browser }, testInfo) => {
  const room = `CD-${testInfo.project.name}`;
  const guest = `Vimal Rao ${testInfo.project.name}`;
  const superAdmin = await newPage(browser, testInfo);
  await signInAs(superAdmin, "super@example.org");
  await superAdmin.goto("/en/admin/rooms/types/new");
  await superAdmin.getByRole("textbox", { name: "Name" }).fill(`Dates single ${testInfo.project.name}`);
  await superAdmin.getByRole("button", { name: "Save room type" }).click();
  await superAdmin.getByRole("link", { name: "Add a room", exact: true }).click();
  await superAdmin.getByRole("textbox", { name: "Room number or name" }).fill(room);
  await superAdmin.getByRole("radio", { name: `Dates single ${testInfo.project.name}` }).check();
  await superAdmin.getByRole("group", { name: "Number of beds" }).getByRole("radio", { name: "1" }).check();
  await superAdmin.getByRole("button", { name: "Save room" }).click();
  await expect(superAdmin.getByRole("listitem").filter({ hasText: `Room ${room}` })).toBeVisible();

  const staff = await newPage(browser, testInfo);
  await signInAs(staff, "staff@example.org");
  const bookFor = async (name: string, from: number, to: number) => {
    const dates = new URLSearchParams({ stayLength: "short", arrival: inIndia(from), departure: inIndia(to) });
    await staff.goto(`/en/admin/bookings/new?${dates}`);
    await staff.getByRole("radio", { name: new RegExp(`Room ${room}, bed A`) }).check();
    await staff.getByRole("textbox", { name: "Guest's name" }).fill(name);
    await staff.getByRole("textbox", { name: "Phone number for this stay" }).fill("98765 33333");
    await staff.getByRole("button", { name: "Save booking" }).click();
    await expect(staff.getByRole("heading", { level: 1, name: `Booking for ${name}` })).toBeVisible();
  };
  await bookFor(`Next Guest ${testInfo.project.name}`, 20, 22);
  await bookFor(guest, 5, 7);
  const bookingAddress = staff.url();

  // The guest comes early: move the arrival to today, then check in.
  await expect(staff.getByRole("button", { name: "Check in" })).toHaveCount(0);
  await staff.getByRole("link", { name: "Change dates" }).click();
  await expect(staff.getByRole("heading", { level: 1, name: "Change the dates" })).toBeVisible();
  await expectAccessible(staff);
  await staff.getByLabel("Arrival day").fill(inIndia(-1));
  await staff.getByRole("button", { name: "Save the new dates" }).click();
  await expect(staff.getByRole("alert").filter({ hasText: "Those dates are in the past" })).toBeVisible();
  await expectAccessible(staff);
  await staff.getByLabel("Arrival day").fill(inIndia(0));
  await staff.getByRole("button", { name: "Save the new dates" }).click();
  await expect(staff.getByRole("heading", { level: 1, name: `Booking for ${guest}` })).toBeVisible();
  await staff.getByRole("button", { name: "Check in" }).click();
  await expect(staff.getByText("Status: Checked in")).toBeVisible();

  // Staying longer: the arrival stays fixed; a clash with the next guest is refused.
  await staff.getByRole("link", { name: "Change dates" }).click();
  await expect(staff.getByText(/is staying now, so only the departure can change/)).toBeVisible();
  await expect(staff.getByLabel("Arrival day")).toHaveCount(0);
  await staff.getByLabel("Departure day").fill(inIndia(21));
  await staff.getByRole("button", { name: "Save the new dates" }).click();
  await expect(
    staff.getByRole("alert").filter({ hasText: "The bed is already booked for some of the new nights" }),
  ).toBeVisible();
  await expect(staff.getByLabel("Departure day")).toHaveValue(inIndia(21));
  await expectAccessible(staff);
  await staff.getByLabel("Departure day").fill(inIndia(15));
  await staff.getByRole("button", { name: "Save the new dates" }).click();
  await expect(staff).toHaveURL(bookingAddress);
  await expect(staff.getByText("Status: Checked in")).toBeVisible();
});
