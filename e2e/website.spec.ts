import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

// Staff change the website's contact details, text, questions, team and
// photos, and visitors see the change straight away. The database is
// imitated by e2e/support/stand-in-content.mjs. This runs after all other
// browser tests (see playwright.config.ts), because it replaces placeholders
// that they check.

// In order, in one worker: the events journey uses the phone and WhatsApp
// numbers that the first journey saves.
test.describe.configure({ mode: "default" });

const WCAG_AA = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];

async function expectAccessible(page: Page) {
  // Staff pages stream their tab title in just after the page itself.
  await expect(page).toHaveTitle(/\S/);
  const results = await new AxeBuilder({ page }).withTags(WCAG_AA).analyze();
  expect(results.violations).toEqual([]);
}

async function signInAs(page: Page, email: string) {
  await page.goto("/en/admin/sign-in");
  await page.getByRole("button", { name: "Sign in with Google" }).click();
  await page.getByRole("link", { name: email }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Today" })).toBeVisible();
}

const saved = (page: Page) => page.getByRole("status").filter({ hasText: /Saved|added/ });

test("staff update the website's contact details and text, and visitors see them", async ({ page }, testInfo) => {
  const hours = `Every day, 10 am to 6 pm (${testInfo.project.name})`;
  await signInAs(page, "staff@example.org");
  await page.getByRole("navigation", { name: "Staff menu" }).getByRole("link", { name: "Website" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Website" })).toBeVisible();
  await expectAccessible(page);

  await page.getByRole("link", { name: /Contact details/ }).click();
  await page.getByRole("textbox", { name: /Main phone number/ }).fill("98765 43210");
  await page.getByRole("textbox", { name: /WhatsApp number/ }).fill("98765 43210");
  await page.getByRole("textbox", { name: /Email address/ }).fill("info at snehabandh");
  await page.getByRole("textbox", { name: /Visiting hours/ }).fill(hours);
  await page.getByRole("textbox", { name: /Directions by road/ }).fill("Turn left after the Kognoli toll plaza.");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Please check the following" })).toContainText(
    "Please enter an email address",
  );
  await expect(page.getByRole("textbox", { name: /Visiting hours/ })).toHaveValue(hours);
  await expectAccessible(page);
  await page.getByRole("textbox", { name: /Email address/ }).fill("info@snehabandh.org");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(saved(page)).toBeVisible();
  await expect(page.getByRole("textbox", { name: /Main phone number/ })).toHaveValue("+91 98765 43210");

  await page.goto("/en/contact");
  await expect(page.getByRole("main").getByRole("link", { name: "+91 98765 43210" }).first()).toHaveAttribute(
    "href",
    "tel:+919876543210",
  );
  await expect(page.getByText(hours)).toBeVisible();
  await expect(page.getByText("Turn left after the Kognoli toll plaza.")).toBeVisible();
  await expect(page.getByRole("banner").getByRole("link", { name: "+91 98765 43210" })).toBeVisible();
  await expectAccessible(page);

  await page.goto("/en/admin/website/text");
  const story = `Snehabandh began in 2020 (${testInfo.project.name}).\n\nIt grew from one family's home.`;
  await page.getByRole("textbox", { name: /Our story/ }).fill(story);
  await page.getByRole("button", { name: "Save" }).click();
  await expect(saved(page)).toBeVisible();
  await page.goto("/en/about");
  await expect(page.getByText(`Snehabandh began in 2020 (${testInfo.project.name}).`)).toBeVisible();
  await expect(page.getByText("It grew from one family's home.")).toBeVisible();
});

test("staff correct the questions, add a team member with a photo, and manage gallery photos", async ({ page }, testInfo) => {
  test.setTimeout(90_000);
  const name = `Nilima Patil ${testInfo.project.name}`;
  const garden = `Residents in the garden (${testInfo.project.name})`;
  await signInAs(page, "staff@example.org");
  const jpeg = await page.screenshot({ type: "jpeg", quality: 60 });

  // Questions: start from the drafts (the first run only), then correct one.
  await page.goto("/en/admin/website/questions");
  await expect(page.getByRole("heading", { level: 1, name: "Questions and answers" })).toBeVisible();
  const start = page.getByRole("button", { name: "Start from the draft answers" });
  if (await start.isVisible()) {
    await expectAccessible(page);
    await start.click();
  }
  await page.getByRole("link", { name: "Change the question: Who can stay at Snehabandh?" }).click();
  await page.getByRole("textbox", { name: "Answer" }).fill(`Active seniors aged 60 and above (${testInfo.project.name}).`);
  await page.getByRole("button", { name: "Save question" }).click();
  await expect(saved(page)).toBeVisible();
  await page.goto("/en/faq");
  await page.getByText("Who can stay at Snehabandh?").click();
  await expect(page.getByText(`Active seniors aged 60 and above (${testInfo.project.name}).`)).toBeVisible();
  await expect(page.getByText("Draft answer – to be checked by Snehabandh")).toHaveCount(0);

  // Team: a new member, then their photograph.
  await page.goto("/en/admin/website/team/new");
  await page.getByRole("textbox", { name: "Name" }).fill(name);
  await page.getByRole("textbox", { name: /Role/ }).fill("Founder");
  await page.getByRole("button", { name: "Save team member" }).click();
  await expect(saved(page)).toBeVisible();
  await page.getByRole("link", { name: `Change ${name}` }).click();
  await page.locator("input[type=file]").setInputFiles({ name: "nilima.jpg", mimeType: "image/jpeg", buffer: jpeg });
  await page.getByRole("textbox", { name: /Describe the photo/ }).fill(`${name} smiling`);
  await page.getByRole("button", { name: "Add photograph" }).click();
  await expect(saved(page)).toBeVisible();
  await expectAccessible(page);
  await page.goto("/en/about");
  await expect(page.getByRole("heading", { name })).toBeVisible();
  await expect(page.getByRole("img", { name: `${name} smiling` })).toBeVisible();

  // Gallery: a file that is not a photo is explained; a photo is added, then hidden.
  await page.goto("/en/admin/website/photos");
  await expectAccessible(page);
  await page.locator("input[type=file]").setInputFiles({
    name: "notes.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("not a photo"),
  });
  await page.getByRole("textbox", { name: /Describe the photo/ }).fill(garden);
  await page.getByRole("radio", { name: /Photo gallery/ }).check();
  await page.getByRole("button", { name: "Add photograph" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Please check the following" })).toContainText(
    "That file is not a photograph",
  );
  await page.locator("input[type=file]").setInputFiles({ name: "garden.jpg", mimeType: "image/jpeg", buffer: jpeg });
  await page.getByRole("textbox", { name: /Describe the photo/ }).fill(garden);
  await page.getByRole("radio", { name: /Photo gallery/ }).check();
  await page.getByRole("button", { name: "Add photograph" }).click();
  await expect(saved(page)).toBeVisible();
  await page.goto("/en/life");
  const photo = page.getByRole("img", { name: garden });
  await expect(photo).toBeVisible();
  const file = await page.request.get((await photo.getAttribute("src")) ?? "");
  expect(file.headers()["content-type"]).toBe("image/jpeg");
  expect((await file.body()).subarray(0, 3)).toEqual(Buffer.from([0xff, 0xd8, 0xff]));

  await page.goto("/en/admin/website/photos");
  await page.getByRole("link", { name: `Change the photo: ${garden}` }).click();
  await page.getByRole("checkbox", { name: /Show on the website/ }).uncheck();
  await page.getByRole("button", { name: "Save photograph" }).click();
  await expect(saved(page)).toBeVisible();
  await page.goto("/en/life");
  await expect(page.getByRole("img", { name: garden })).toHaveCount(0);

  // The change log names what changed.
  await page.goto("/en/admin");
  await page.getByRole("button", { name: "Sign out" }).click();
  await signInAs(page, "super@example.org");
  await page.goto("/en/admin/changes");
  await expect(page.getByRole("listitem").filter({ hasText: "question: Who can stay at Snehabandh?" }).first()).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: `team member: ${name}` }).first()).toBeVisible();
});

test("staff add an event with a photo, visitors see it and can join, and a cancelled event says so", async ({ page }, testInfo) => {
  const inIndia = (days: number) =>
    new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date(Date.now() + days * 864e5));
  const soon = `Diwali celebration ${testInfo.project.name}`;
  const before = `Eye camp ${testInfo.project.name}`;
  await signInAs(page, "staff@example.org");
  const jpeg = await page.screenshot({ type: "jpeg", quality: 60 });

  await page.goto("/en/admin/website/events");
  await expectAccessible(page);
  const addEvent = async (title: string, date: string, start: string, end: string) => {
    await page.getByRole("link", { name: "Add an event" }).click();
    await page.getByRole("textbox", { name: /Name of the event/ }).fill(title);
    await page.getByLabel("Date").fill(date);
    await page.getByLabel(/Start time/).fill(start);
    await page.getByLabel(/End time/).fill(end);
    await page.getByRole("textbox", { name: /Where/ }).fill("Main hall");
    await page.getByRole("textbox", { name: /What happens/ }).fill("Lamps, sweets and music.\n\nFamilies welcome.");
    await page.getByRole("button", { name: "Save event" }).click();
  };

  // An end time before the start is explained, and what was typed is kept.
  await addEvent(soon, inIndia(10), "18:00", "17:00");
  await expect(page.getByRole("alert").filter({ hasText: "Please check the following" })).toContainText(
    "The end time must be after the start time.",
  );
  await expect(page.getByRole("textbox", { name: /Name of the event/ })).toHaveValue(soon);
  await expectAccessible(page);
  await page.getByLabel(/End time/).fill("19:30");
  await page.getByRole("button", { name: "Save event" }).click();
  await expect(saved(page)).toBeVisible();
  await addEvent(before, inIndia(-10), "10:00", "");
  await expect(saved(page)).toBeVisible();
  await expect(page.getByRole("region", { name: "Coming up" })).toContainText(soon);
  await expect(page.getByRole("region", { name: "Past" })).toContainText(before);

  await page.getByRole("link", { name: `Change ${before}` }).click();
  await page.locator("input[type=file]").setInputFiles({ name: "camp.jpg", mimeType: "image/jpeg", buffer: jpeg });
  await page.getByRole("textbox", { name: /Describe the photo/ }).fill(`Doctors at the ${before}`);
  await page.getByRole("button", { name: "Add photograph" }).click();
  await expect(saved(page)).toBeVisible();
  await expectAccessible(page);

  // Visitors: the coming event with join buttons, the past one with its photo.
  await page.goto("/en/events");
  const coming = page.getByRole("region", { name: "Coming up" }).getByRole("article", { name: soon });
  await expect(coming).toContainText("6:00 pm to 7:30 pm");
  await expect(coming).toContainText("Families welcome.");
  await expect(coming.getByRole("link", { name: "Call to join" })).toHaveAttribute("href", /^tel:\+/);
  await expect(coming.getByRole("link", { name: "WhatsApp to join" })).toHaveAttribute(
    "href",
    new RegExp(`^https://wa\\.me/\\d+\\?text=.*${encodeURIComponent(soon)}`),
  );
  const past = page.getByRole("region", { name: "Recent events" }).getByRole("article", { name: before });
  await expect(past.getByRole("img", { name: `Doctors at the ${before}` })).toBeVisible();
  await expect(past.getByRole("link", { name: "Call to join" })).toHaveCount(0);
  await expectAccessible(page);

  // Cancelled: still listed, marked, without join buttons.
  await page.goto("/en/admin/website/events");
  await page.getByRole("link", { name: `Change ${soon}` }).click();
  await page.getByRole("checkbox", { name: /Cancelled/ }).check();
  await page.getByRole("button", { name: "Save event" }).click();
  await expect(saved(page)).toBeVisible();
  await page.goto("/en/events");
  const off = page.getByRole("article", { name: new RegExp(soon) });
  await expect(off).toContainText("This event will not take place.");
  await expect(off.getByRole("link", { name: "Call to join" })).toHaveCount(0);

  // Hidden: gone from the public page.
  await page.goto("/en/admin/website/events");
  await page.getByRole("link", { name: `Change ${soon}` }).click();
  await page.getByRole("checkbox", { name: /Show on the website/ }).uncheck();
  await page.getByRole("button", { name: "Save event" }).click();
  await expect(saved(page)).toBeVisible();
  await page.goto("/en/events");
  await expect(page.getByRole("article", { name: new RegExp(soon) })).toHaveCount(0);
});
