import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const WCAG_AA = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];

const pages = [
  { path: "/en/about", heading: "About us" },
  { path: "/en/rooms", heading: "Rooms and facilities" },
  { path: "/en/life", heading: "Life at Snehabandh" },
  { path: "/en/events", heading: "Events" },
  { path: "/en/enquire", heading: "Enquire about a stay" },
  { path: "/en/visit", heading: "Book a visit" },
  { path: "/en/volunteer", heading: "Volunteer with us" },
  { path: "/en/faq", heading: "Common questions" },
  { path: "/en/contact", heading: "Contact us" },
  { path: "/en/privacy", heading: "Privacy notice" },
];

// On a phone the menu sits behind a "Menu" button; on desktop it is always open.
async function openMenuIfHidden(page: Page) {
  const menuButton = page.getByRole("button", { name: "Menu" });
  if (await menuButton.isVisible()) await menuButton.click();
}

for (const { path, heading } of pages) {
  test.describe(heading, () => {
    test("shows its heading and has no accessibility violations", async ({ page }) => {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
      await expect(page).toHaveTitle(`${heading} | Snehabandh`);
      // Staff pages stream their tab title in just after the page itself.
      await expect(page).toHaveTitle(/\S/);
      const results = await new AxeBuilder({ page }).withTags(WCAG_AA).analyze();
      expect(results.violations).toEqual([]);
    });

    test("fits the screen without sideways scrolling", async ({ page }) => {
      await page.goto(path);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(overflow).toBeLessThanOrEqual(0);
    });
  });
}

test("visitor can move between pages using the menu", async ({ page }) => {
  await page.goto("/en");
  const menu = page.getByRole("navigation", { name: "Main" });

  await openMenuIfHidden(page);
  await menu.getByRole("link", { name: "About us" }).click();
  await expect(page).toHaveURL(/\/en\/about$/);
  await expect(page.getByRole("heading", { level: 1, name: "About us" })).toBeVisible();

  await openMenuIfHidden(page);
  await expect(menu.getByRole("link", { name: "About us" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  // The open menu on a phone is checked for accessibility too.
  // Staff pages stream their tab title in just after the page itself.
  await expect(page).toHaveTitle(/\S/);
  const results = await new AxeBuilder({ page }).withTags(WCAG_AA).analyze();
  expect(results.violations).toEqual([]);

  await menu.getByRole("link", { name: "Contact" }).click();
  await expect(page).toHaveURL(/\/en\/contact$/);
  await expect(page.getByRole("heading", { level: 1, name: "Contact us" })).toBeVisible();
});

test("footer shows the address, registration details and page links", async ({ page }) => {
  await page.goto("/en");
  const footer = page.getByRole("contentinfo");
  await expect(footer.getByRole("heading", { name: "Address" })).toBeVisible();
  await expect(footer.getByText("Kolhapur 416216")).toBeVisible();
  await expect(footer.getByText("80G registration number")).toBeVisible();
  await footer.getByRole("link", { name: "Contact" }).click();
  await expect(page).toHaveURL(/\/en\/contact$/);
});

test("content not yet supplied is clearly marked as a placeholder", async ({ page }) => {
  await page.goto("/en/about");
  await expect(page.getByText("Placeholder – real text to come").first()).toBeVisible();
  await page.goto("/en/contact");
  await expect(page.getByRole("main").getByText("To be added").first()).toBeVisible();
});

test("contact page shows the address and a working email link", async ({ page }) => {
  await page.goto("/en/contact");
  const main = page.getByRole("main");
  await expect(main.getByText("Mattivade Road")).toBeVisible();
  await expect(main.getByRole("link", { name: "info@snehabandh.org" })).toHaveAttribute(
    "href",
    "mailto:info@snehabandh.org",
  );
});

test("visitor can reach the rooms and daily life pages from the menu", async ({ page }) => {
  await page.goto("/en");
  const menu = page.getByRole("navigation", { name: "Main" });

  await openMenuIfHidden(page);
  await menu.getByRole("link", { name: "Rooms" }).click();
  await expect(page).toHaveURL(/\/en\/rooms$/);
  await expect(page.getByRole("heading", { name: "Our rooms" })).toBeVisible();
  await expect(page.getByText("From, per month").first()).toBeVisible();

  await openMenuIfHidden(page);
  await menu.getByRole("link", { name: "Daily life" }).click();
  await expect(page).toHaveURL(/\/en\/life$/);
  await expect(page.getByRole("heading", { name: "Photo gallery" })).toBeVisible();
});

test("the home page leads straight to an enquiry or a visit", async ({ page }) => {
  await page.goto("/en");
  const main = page.getByRole("main");
  await main.getByRole("link", { name: "Enquire about a stay" }).click();
  await expect(page).toHaveURL(/\/en\/enquire$/);

  await page.goto("/en");
  await main.getByRole("link", { name: "Book a visit" }).first().click();
  await expect(page).toHaveURL(/\/en\/visit$/);

  await page.goto("/en");
  await main.getByRole("link", { name: "See rooms and prices" }).click();
  await expect(page).toHaveURL(/\/en\/rooms$/);
});

test("a visitor can open a question to read its answer", async ({ page }) => {
  await page.goto("/en/faq");
  const answer = page.getByText(/UPI, bank transfer or cash/);
  await expect(answer).toBeHidden();
  await page.getByText("How do I pay?").click();
  await expect(answer).toBeVisible();
  const opened = page.locator("details", { hasText: "How do I pay?" });
  await expect(opened.getByText("Draft answer – to be checked by Snehabandh")).toBeVisible();
  // Staff pages stream their tab title in just after the page itself.
  await expect(page).toHaveTitle(/\S/);
  const results = await new AxeBuilder({ page }).withTags(WCAG_AA).analyze();
  expect(results.violations).toEqual([]);
});

test("the privacy notice is reached from the footer and is clearly a draft", async ({ page }) => {
  await page.goto("/en");
  // In the footer, not the top menu.
  await openMenuIfHidden(page);
  await expect(page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Privacy" })).toHaveCount(0);
  await page.getByRole("contentinfo").getByRole("link", { name: "Privacy" }).click();
  await expect(page).toHaveURL(/\/en\/privacy$/);
  await expect(page.getByText("Draft – to be approved by Snehabandh")).toBeVisible();
  await expect(page.getByRole("heading", { level: 2, name: "Your rights" })).toBeVisible();
  await expect(page.getByRole("heading", { level: 2, name: "How long we keep it" })).toBeVisible();
});

test("staff can reach the sign-in page from the footer, not the top menu", async ({ page }) => {
  await page.goto("/en");
  await expect(
    page.getByRole("banner").getByRole("link", { name: "Staff sign in" }),
  ).toHaveCount(0);
  await page.getByRole("contentinfo").getByRole("link", { name: "Staff sign in" }).click();
  await expect(page).toHaveURL(/\/en\/admin/);
  await expect(page.getByRole("button", { name: "Sign in with Google" })).toBeVisible();
  const results = await new AxeBuilder({ page }).withTags(WCAG_AA).analyze();
  expect(results.violations).toEqual([]);
});
