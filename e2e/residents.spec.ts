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
  // Lines name a record by its random ID ("#3f9c…"), which can contain any
  // digits by chance, so the IDs are left out before looking for the details.
  const shown = (await entries.allInnerTexts()).map((t) => t.replace(/#[0-9a-f-]{36}/g, "#…"));
  for (const secret of ["9012", "Ravi", "91234", "I agree"]) {
    expect(shown.filter((t) => t.includes(secret))).toEqual([]);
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

test("only care staff and super admins see and change a resident's health notes; the change log never copies them", async ({
  browser,
}, testInfo) => {
  const room = `H-${testInfo.project.name}`;
  const guest = `Vimal Kale ${testInfo.project.name}`;

  const superAdmin = await newPage(browser, testInfo);
  await signInAs(superAdmin, "super@example.org");
  await superAdmin.goto("/en/admin/rooms/types/new");
  await superAdmin.getByRole("textbox", { name: "Name" }).fill(`Health single ${testInfo.project.name}`);
  await superAdmin.getByRole("button", { name: "Save room type" }).click();
  await superAdmin.getByRole("link", { name: "Add a room", exact: true }).click();
  await superAdmin.getByRole("textbox", { name: "Room number or name" }).fill(room);
  await superAdmin.getByRole("radio", { name: `Health single ${testInfo.project.name}` }).check();
  await superAdmin.getByRole("group", { name: "Number of beds" }).getByRole("radio", { name: "1" }).check();
  await superAdmin.getByRole("button", { name: "Save room" }).click();
  await expect(superAdmin.getByRole("listitem").filter({ hasText: `Room ${room}` })).toBeVisible();
  const dates = new URLSearchParams({ stayLength: "long", arrival: inIndia(0), departure: "" });
  await superAdmin.goto(`/en/admin/bookings/new?${dates}`);
  await superAdmin.getByRole("radio", { name: new RegExp(`Room ${room}, bed A`) }).check();
  await superAdmin.getByRole("textbox", { name: "Guest's name" }).fill(guest);
  await superAdmin.getByRole("textbox", { name: "Phone number for this stay" }).fill("98765 11111");
  await superAdmin.getByRole("button", { name: "Save booking" }).click();
  await superAdmin.getByRole("link", { name: "Add resident details" }).click();
  await superAdmin.getByRole("checkbox", { name: /has read or heard these words and agrees/ }).check();
  await superAdmin.getByRole("button", { name: "Save resident" }).click();
  await expect(superAdmin.getByRole("heading", { level: 1, name: guest })).toBeVisible();
  const record = superAdmin.url();

  // Care staff add the notes; a mistake is explained and the notes kept.
  const carer = await newPage(browser, testInfo);
  await signInAs(carer, "carer@example.org");
  await carer.goto(record);
  const health = carer.getByRole("region", { name: "Health notes" });
  await expect(health).toContainText("No health notes yet.");
  await health.getByRole("link", { name: "Add health notes" }).click();
  await expect(carer.getByRole("heading", { level: 1, name: `Health notes for ${guest}` })).toBeVisible();
  await expect(carer).not.toHaveURL(/Metformin|Penicillin/);
  await carer.getByRole("textbox", { name: "Doctor's name" }).fill("Dr Patil");
  await carer.getByRole("textbox", { name: "Doctor's phone number" }).fill("123");
  await carer.getByRole("textbox", { name: "Medicines" }).fill("Metformin 500 mg, morning and night");
  await carer.getByRole("textbox", { name: "Allergies" }).fill("Penicillin");
  await carer.getByRole("button", { name: "Save health notes" }).click();
  await expect(carer.getByRole("alert").filter({ hasText: "Please check the following" })).toContainText(
    "Please enter a phone number with 10 to 15 digits",
  );
  await expect(carer.getByRole("textbox", { name: "Medicines" })).toHaveValue("Metformin 500 mg, morning and night");
  await expectAccessible(carer);
  await carer.getByRole("textbox", { name: "Doctor's phone number" }).fill("98220 12345");
  await carer.getByRole("button", { name: "Save health notes" }).click();
  await expect(carer.getByRole("status")).toHaveText("Saved.");
  await expect(health).toContainText("Metformin 500 mg, morning and night");
  await expect(health).toContainText("Penicillin");
  await expect(health).toContainText("Last changed on");
  await expect(health.getByRole("link", { name: "Call the doctor (Dr Patil)" })).toHaveAttribute("href", "tel:+919822012345");
  await expectAccessible(carer);

  // Other staff see that the notes exist only for care staff, and cannot open them.
  const staff = await newPage(browser, testInfo);
  await signInAs(staff, "staff@example.org");
  await staff.goto(record);
  await expect(staff.getByRole("region", { name: "Health notes" })).toContainText(
    "Health notes are shown only to care staff and super admins.",
  );
  await expect(staff.getByText("Metformin")).toHaveCount(0);
  await staff.goto(`${record}/health`);
  await expect(staff.getByText("Only care staff and super admins can see or change health notes.")).toBeVisible();
  await expect(staff.getByRole("textbox", { name: "Medicines" })).toHaveCount(0);
  await expectAccessible(staff);

  // Super admins see them too; the change log says they changed, never what they say.
  await superAdmin.goto(record);
  await expect(superAdmin.getByRole("region", { name: "Health notes" })).toContainText("Penicillin");
  await superAdmin.goto("/en/admin/changes");
  const entries = superAdmin.getByRole("listitem").filter({ hasText: "health notes" });
  await expect(entries.first()).toBeVisible();
  for (const secret of ["Metformin", "Penicillin", "Dr Patil", "12345"]) {
    await expect(superAdmin.getByRole("main")).not.toContainText(secret);
  }
});

test("a super admin gives a resident a copy of their data and removes their details on request", async ({
  browser,
}, testInfo) => {
  const room = `D-${testInfo.project.name}`;
  const guest = `Sushila Gokhale ${testInfo.project.name}`;

  const admin = await newPage(browser, testInfo);
  await signInAs(admin, "super@example.org");
  await admin.goto("/en/admin/rooms/types/new");
  await admin.getByRole("textbox", { name: "Name" }).fill(`Data single ${testInfo.project.name}`);
  await admin.getByRole("button", { name: "Save room type" }).click();
  await admin.getByRole("link", { name: "Add a room", exact: true }).click();
  await admin.getByRole("textbox", { name: "Room number or name" }).fill(room);
  await admin.getByRole("radio", { name: `Data single ${testInfo.project.name}` }).check();
  await admin.getByRole("group", { name: "Number of beds" }).getByRole("radio", { name: "1" }).check();
  await admin.getByRole("button", { name: "Save room" }).click();
  await expect(admin.getByRole("listitem").filter({ hasText: `Room ${room}` })).toBeVisible();
  const dates = new URLSearchParams({ stayLength: "long", arrival: inIndia(0), departure: "" });
  await admin.goto(`/en/admin/bookings/new?${dates}`);
  await admin.getByRole("radio", { name: new RegExp(`Room ${room}, bed A`) }).check();
  await admin.getByRole("textbox", { name: "Guest's name" }).fill(guest);
  await admin.getByRole("textbox", { name: "Phone number for this stay" }).fill("98765 22222");
  await admin.getByRole("button", { name: "Save booking" }).click();
  await expect(admin.getByRole("heading", { level: 1, name: `Booking for ${guest}` })).toBeVisible();
  const booking = admin.url();
  await admin.getByRole("link", { name: "Add resident details" }).click();
  await admin.getByRole("radio", { name: "Aadhaar" }).check();
  await admin.getByRole("textbox", { name: /Last 4 characters/ }).fill("4321");
  await admin.getByRole("checkbox", { name: /has read or heard these words and agrees/ }).check();
  await admin.getByRole("button", { name: "Save resident" }).click();
  await expect(admin.getByRole("heading", { level: 1, name: guest })).toBeVisible();
  const record = admin.url().split("?")[0];
  await admin.getByRole("link", { name: "Add an emergency contact" }).click();
  await admin.getByRole("textbox", { name: "Name" }).fill("Meena Gokhale");
  await admin.getByRole("textbox", { name: "Relationship" }).fill("Daughter");
  await admin.getByRole("textbox", { name: "Phone number" }).fill("91234 33333");
  await admin.getByRole("button", { name: "Save contact" }).click();
  await admin.getByRole("region", { name: "Health notes" }).getByRole("link", { name: "Add health notes" }).click();
  await admin.getByRole("textbox", { name: "Allergies" }).fill("Sulpha drugs");
  await admin.getByRole("button", { name: "Save health notes" }).click();
  await expect(admin.getByRole("status")).toHaveText("Saved.");

  // A copy of everything held, ready to print or save as PDF.
  await admin.getByRole("region", { name: "Resident's own data" }).getByRole("link", { name: /Print or save a copy/ }).click();
  await expect(admin.getByRole("heading", { level: 1, name: `What Snehabandh holds about ${guest}` })).toBeVisible();
  for (const shown of ["Aadhaar ending 4321", "Meena Gokhale (Daughter)", "91234 33333", "Sulpha drugs", "I agree that Snehabandh keeps"]) {
    await expect(admin.getByRole("main")).toContainText(shown);
  }
  await expect(admin.getByRole("button", { name: "Print or save as PDF" })).toBeVisible();
  await expectAccessible(admin);

  // Other staff can do neither.
  const staff = await newPage(browser, testInfo);
  await signInAs(staff, "staff@example.org");
  await staff.goto(record);
  await expect(staff.getByRole("region", { name: "Resident's own data" })).toHaveCount(0);
  await staff.goto(`${record}/copy`);
  await expect(staff.getByText("Only super admins can give a copy of a resident's data or remove it.")).toBeVisible();
  await expect(staff.getByRole("main")).not.toContainText("4321");

  // Removal: refused during a stay, and only once confirmed.
  await admin.goto(`${record}/remove`);
  await expect(admin.getByRole("heading", { level: 1, name: `Remove the personal details of ${guest}` })).toBeVisible();
  await admin.getByRole("radio", { name: "The resident or their family asked" }).check();
  await admin.getByRole("checkbox", { name: "I understand this cannot be undone" }).check();
  await admin.getByRole("button", { name: "Remove the details" }).click();
  await expect(admin.getByRole("alert").filter({ hasText: "stay booked" })).toContainText(
    "The resident has a stay booked or under way.",
  );
  await expectAccessible(admin);
  await admin.goto(booking);
  await admin.getByRole("button", { name: "Cancel the booking" }).click();
  await expect(admin.getByText("Status: Cancelled")).toBeVisible();
  await admin.goto(`${record}/remove`);
  await admin.getByRole("radio", { name: "The resident or their family asked" }).check();
  await admin.getByRole("button", { name: "Remove the details" }).click();
  await expect(admin.getByRole("alert").filter({ hasText: "Please check the following" })).toContainText(
    "Please tick the box to confirm.",
  );
  await admin.getByRole("checkbox", { name: "I understand this cannot be undone" }).check();
  await admin.getByRole("button", { name: "Remove the details" }).click();

  await expect(admin.getByRole("heading", { level: 1, name: guest })).toBeVisible();
  await expect(admin.getByText(/Personal details removed on .* \(at the resident's request\)/)).toBeVisible();
  await expect(admin.getByText("No emergency contact yet.", { exact: false })).toBeVisible();
  // Nothing can be added back: the health notes and every add or change link are gone.
  await expect(admin.getByRole("region", { name: "Health notes" })).toHaveCount(0);
  for (const name of ["Add an emergency contact", "Change details", "Add health notes"]) {
    await expect(admin.getByRole("link", { name })).toHaveCount(0);
  }
  await expect(admin.getByRole("main")).not.toContainText("4321");
  await expect(admin.getByRole("link", { name: "Remove personal details" })).toHaveCount(0);
  await expectAccessible(admin);
  await admin.goto(booking);
  await expect(admin.getByText("Removed with the resident's details")).toBeVisible();
  await expect(admin.getByRole("link", { name: /^Call / })).toHaveCount(0);

  // The change log says what was removed, never the details.
  await admin.goto("/en/admin/changes");
  await expect(admin.getByRole("listitem").filter({ hasText: "Removed" }).first()).toBeVisible();
  // Lines name some records by their random ID ("#3f9c…"), which can contain
  // any 4 digits by chance, so IDs are blanked out before looking for details.
  const logText = (await admin.getByRole("main").innerText()).replace(/#[0-9a-f-]{36}/g, "#…");
  for (const secret of ["4321", "Meena", "33333", "Sulpha", "22222"]) {
    expect(logText).not.toContain(secret);
  }

  // Nobody here is past the one-year keeping period yet.
  await admin.goto("/en/admin/residents/keeping");
  await expect(admin.getByText("Nobody is past the keeping period.")).toBeVisible();
  await expectAccessible(admin);
});
