import { expect, test } from "@playwright/test";

test("search engines get a sitemap listing every page", async ({ request }) => {
  const response = await request.get("/sitemap.xml");
  expect(response.status()).toBe(200);
  const xml = await response.text();
  for (const path of ["", "/about", "/rooms", "/life", "/enquire", "/visit", "/faq", "/contact", "/privacy"]) {
    expect(xml).toContain(`<loc>https://www.snehabandh.org/en${path}</loc>`);
  }
  // The Marathi draft stays out until it has been checked.
  expect(xml).not.toContain("/mr");
});

test("search engines are allowed in and pointed to the sitemap", async ({ request }) => {
  const response = await request.get("/robots.txt");
  expect(response.status()).toBe(200);
  const text = await response.text();
  expect(text).toContain("Allow: /");
  expect(text).toContain("Sitemap: https://www.snehabandh.org/sitemap.xml");
});

test("each page tells search engines its title, description and main address", async ({
  page,
}) => {
  await page.goto("/en/rooms");
  await expect(page).toHaveTitle("Rooms and facilities | Snehabandh");
  await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", /Comfortable rooms/);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    "href",
    "https://www.snehabandh.org/en/rooms",
  );
  await expect(page.locator('meta[property="og:title"]')).toHaveAttribute(
    "content",
    "Rooms and facilities",
  );

  await page.goto("/en");
  await expect(page).toHaveTitle("Snehabandh | A caring home for active seniors");
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    "href",
    "https://www.snehabandh.org/en",
  );
});
