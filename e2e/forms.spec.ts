import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { received } from "./support/records";

const WCAG_AA = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];

async function expectAccessible(page: Page) {
  // Staff pages stream their tab title in just after the page itself.
  await expect(page).toHaveTitle(/\S/);
  const results = await new AxeBuilder({ page }).withTags(WCAG_AA).analyze();
  expect(results.violations).toEqual([]);
}

/** The form's error box. (Next.js adds an empty alert of its own for page changes.) */
function errorBox(page: Page) {
  return page.getByRole("alert").filter({ hasText: /\S/ });
}

/** A date a week from now, as the date box expects it (YYYY-MM-DD). */
function nextWeek(): string {
  return new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10);
}

test.describe("Enquire about a stay", () => {
  test("a visitor who leaves fields out is told what to fix, in plain words", async ({ page }) => {
    await page.goto("/en/enquire");
    await page.getByRole("button", { name: "Send enquiry" }).click();

    const summary = errorBox(page);
    await expect(summary).toBeFocused();
    await expect(summary).toContainText("Your name: Please fill in this field.");
    await expect(summary).toContainText("Who is the stay for?: Please choose one of the options.");
    await expect(summary).toContainText("Agreeing to be contacted: Please tick the box");
    await expect(page.getByRole("textbox", { name: "Your name" })).toHaveAttribute("aria-invalid", "true");
    await expectAccessible(page);

    await summary.getByRole("link", { name: /Your phone number/ }).click();
    await expect(page.getByRole("textbox", { name: "Your phone number" })).toBeFocused();
  });

  test("a visitor can send an enquiry and is offered phone and WhatsApp", async ({
    page,
    request,
  }, testInfo) => {
    const name = `Asha Kulkarni ${testInfo.project.name}`;
    await page.goto("/en/enquire");
    await page.getByRole("textbox", { name: "Your name" }).fill(name);
    await page.getByRole("textbox", { name: "Your phone number" }).fill("+91 98765 43210");
    await page.getByRole("radio", { name: "A parent or relative" }).check();
    await page.getByRole("radio", { name: /Short stay/ }).check();
    await page.getByRole("textbox", { name: /When would the stay start/ }).fill("From 10 January");
    await page.getByRole("checkbox", { name: /I agree that Snehabandh may contact me/ }).check();
    await page.getByRole("button", { name: "Send enquiry" }).click();

    const heading = page.getByRole("heading", { name: /We have received your enquiry/ });
    await expect(heading).toBeFocused();
    await expect(page.getByText("WhatsApp number to be added")).toBeVisible();
    await expectAccessible(page);

    const all = await received(request);
    const saved = all.find((r) => r.kind === "row" && r.row.name === name);
    expect(saved).toMatchObject({
      table: "enquiries",
      apikey: "test-secret-key",
      alertSent: true,
      row: { facility_id: "kagal", stay_for: "relative", stay_length: "short", room_type: "notSure" },
    });
    const email = all.find((r) => r.kind === "email" && r.email.subject.includes(name));
    expect(email).toMatchObject({ email: { to: ["inbox@example.org"] } });
  });

  test("if sending fails, nothing the visitor typed is lost", async ({ page }) => {
    await page.goto("/en/enquire");
    await page.getByRole("textbox", { name: "Your name" }).fill("Service Down");
    await page.getByRole("textbox", { name: "Your phone number" }).fill("9876543210");
    await page.getByRole("radio", { name: "Myself" }).check();
    await page.getByRole("radio", { name: /Long stay/ }).check();
    await page.getByRole("textbox", { name: /Anything else/ }).fill("I use a wheelchair.");
    await page.getByRole("checkbox", { name: /I agree/ }).check();
    await page.getByRole("button", { name: "Send enquiry" }).click();

    await expect(errorBox(page)).toContainText("Please try again in a few minutes");
    await expect(page.getByRole("textbox", { name: "Your name" })).toHaveValue("Service Down");
    await expect(page.getByRole("radio", { name: "Myself" })).toBeChecked();
    await expect(page.getByRole("textbox", { name: /Anything else/ })).toHaveValue("I use a wheelchair.");
    await expect(page.getByRole("checkbox", { name: /I agree/ })).toBeChecked();
    await expectAccessible(page);
  });
});

test.describe("Book a visit", () => {
  test("a date in the past is explained", async ({ page }) => {
    await page.goto("/en/visit");
    await page.getByLabel("Which day would you like to visit?").fill("2020-01-01");
    await page.getByRole("button", { name: "Request a visit" }).click();
    await expect(errorBox(page)).toContainText("Please choose a date from today onwards.");
    await expect(page.getByLabel("Which day would you like to visit?")).toHaveValue("2020-01-01");
    await expectAccessible(page);
  });

  test("a visitor can request a visit", async ({ page, request }, testInfo) => {
    const name = `Ravi Patil ${testInfo.project.name}`;
    const date = nextWeek();
    await page.goto("/en/visit");
    await expect(page.getByText("Our visiting days and hours will be listed here.")).toBeVisible();
    await page.getByRole("textbox", { name: "Your name" }).fill(name);
    await page.getByRole("textbox", { name: "Your phone number" }).fill("+44 20 7946 0958");
    await page.getByLabel("Which day would you like to visit?").fill(date);
    await page.getByRole("radio", { name: "Afternoon" }).check();
    await page.getByRole("spinbutton", { name: "How many people will come?" }).fill("3");
    await page.getByRole("checkbox", { name: /about this visit/ }).check();
    await page.getByRole("button", { name: "Request a visit" }).click();

    await expect(page.getByRole("heading", { name: /We have received your visit request/ })).toBeFocused();
    await expectAccessible(page);

    const saved = (await received(request)).find((r) => r.kind === "row" && r.row.name === name);
    expect(saved).toMatchObject({
      table: "visit_requests",
      alertSent: true,
      row: { visit_date: date, time_of_day: "afternoon", visitors: 3, facility_id: "kagal" },
    });
  });
});

test("spam that fills in the hidden field is quietly ignored", async ({ page, request }) => {
  await page.goto("/en/enquire");
  await page.getByRole("textbox", { name: "Your name" }).fill("Spam Robot");
  await page.locator("#field-website").fill("http://spam.example");
  await page.getByRole("button", { name: "Send enquiry" }).click();
  await expect(page.getByRole("heading", { name: /We have received your enquiry/ })).toBeVisible();
  const all = await received(request);
  expect(JSON.stringify(all)).not.toContain("Spam Robot");
});
