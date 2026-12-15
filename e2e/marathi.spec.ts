import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

// The draft Marathi site: reached from the language link at the top of every
// page, clearly marked as a draft, hidden from search engines, accessible,
// and fitting a phone screen.

const WCAG_AA = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];

async function expectAccessible(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(WCAG_AA).analyze();
  expect(results.violations).toEqual([]);
}

const pages = [
  { path: "/mr", heading: "सक्रिय ज्येष्ठ नागरिकांसाठी मायेचे घर" },
  { path: "/mr/about", heading: "आमच्याविषयी" },
  { path: "/mr/rooms", heading: "खोल्या आणि सुविधा" },
  { path: "/mr/life", heading: "स्नेहबंधमधील जीवन" },
  { path: "/mr/enquire", heading: "मुक्कामाविषयी चौकशी करा" },
  { path: "/mr/visit", heading: "भेट ठरवा" },
  { path: "/mr/faq", heading: "नेहमीचे प्रश्न" },
  { path: "/mr/contact", heading: "संपर्क करा" },
  { path: "/mr/privacy", heading: "गोपनीयता सूचना" },
];

for (const { path, heading } of pages) {
  test(`Marathi ${path} is marked as a draft, accessible, and fits the screen`, async ({ page }) => {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("lang", "mr");
    await expect(page.getByText("हे मराठी भाषांतर मसुदा आहे")).toBeVisible();
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
    await expectAccessible(page);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
}

test("a visitor switches to Marathi and back on the same page", async ({ page }) => {
  await page.goto("/en/rooms");
  await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
  await page.getByRole("link", { name: "मराठी" }).click();
  await expect(page).toHaveURL(/\/mr\/rooms$/);
  await expect(page.getByRole("heading", { level: 1, name: "खोल्या आणि सुविधा" })).toBeVisible();
  await page.getByRole("link", { name: "English" }).click();
  await expect(page).toHaveURL(/\/en\/rooms$/);
  await expect(page.getByRole("heading", { level: 1, name: "Rooms and facilities" })).toBeVisible();
});

test("the Marathi enquiry form explains mistakes in Marathi", async ({ page }) => {
  await page.goto("/mr/enquire");
  await page.getByRole("button", { name: "चौकशी पाठवा" }).click();
  const problems = page.getByRole("alert").filter({ hasText: "कृपया खालील गोष्टी तपासा:" });
  await expect(problems).toContainText("कृपया हे भरा.");
  await expectAccessible(page);
});
