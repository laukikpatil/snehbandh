import { createHmac } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type APIRequestContext, type Browser, type Page, type TestInfo } from "@playwright/test";
import { servicesPort } from "../playwright.config";

// Razorpay payment links: staff make a link for a booking and share it on
// WhatsApp; when Razorpay's signed message says it was paid, the receipt is
// issued by itself, once. Razorpay and the database are imitated by
// e2e/support/stand-in-links.mjs.

const WCAG_AA = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];
const services = `http://localhost:${servicesPort}`;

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

/** Sends Razorpay's message about a link, signed (or not) like Razorpay would. */
async function razorpaySays(request: APIRequestContext, event: string, link: { id: string; reference_id: string; amount: number }, secret = "test-webhook-secret") {
  const body = JSON.stringify({
    entity: "event",
    event,
    payload: {
      payment_link: { entity: { id: link.id, reference_id: link.reference_id, amount_paid: link.amount, status: "paid" } },
      payment: { entity: { id: "pay_StandIn12345", amount: link.amount, method: "upi", status: "captured" } },
    },
  });
  const signature = createHmac("sha256", secret).update(body).digest("hex");
  return request.post("/api/razorpay/webhook", {
    data: body,
    headers: { "Content-Type": "application/json", "X-Razorpay-Signature": signature, "x-razorpay-event-id": `evt_${Date.now()}` },
  });
}

async function linksAtRazorpay(request: APIRequestContext) {
  const response = await request.get(`${services}/razorpay/test/links`);
  return (await response.json()) as { id: string; reference_id: string; amount: number; status: string; notify: unknown }[];
}

test("staff send a payment link; the receipt is issued once when Razorpay says it was paid", async ({ browser, request }, testInfo) => {
  const room = `L-${testInfo.project.name}`;
  const guest = `Vimal Joshi ${testInfo.project.name}`;
  // Different amounts at each screen width, so each test finds its own link at Razorpay.
  const amount = testInfo.project.name === "phone" ? "8,000" : "9,000";
  const paise = Number(amount.replace(",", "")) * 100;

  const superAdmin = await newPage(browser, testInfo);
  await signInAs(superAdmin, "super@example.org");
  await superAdmin.goto("/en/admin/rooms/types/new");
  await superAdmin.getByRole("textbox", { name: "Name" }).fill(`Link single ${testInfo.project.name}`);
  await superAdmin.getByRole("button", { name: "Save room type" }).click();
  await superAdmin.getByRole("link", { name: "Add a room", exact: true }).click();
  await superAdmin.getByRole("textbox", { name: "Room number or name" }).fill(room);
  await superAdmin.getByRole("radio", { name: `Link single ${testInfo.project.name}` }).check();
  await superAdmin.getByRole("group", { name: "Number of beds" }).getByRole("radio", { name: "1" }).check();
  await superAdmin.getByRole("button", { name: "Save room" }).click();
  await expect(superAdmin.getByRole("listitem").filter({ hasText: `Room ${room}` })).toBeVisible();

  const staff = await newPage(browser, testInfo);
  await signInAs(staff, "staff@example.org");
  const params = new URLSearchParams({ stayLength: "short", arrival: inIndia(30), departure: inIndia(35) });
  await staff.goto(`/en/admin/bookings/new?${params}`);
  await staff.getByRole("radio", { name: new RegExp(`Room ${room}, bed A`) }).check();
  await staff.getByRole("textbox", { name: "Guest's name" }).fill(guest);
  await staff.getByRole("textbox", { name: "Phone number for this stay" }).fill("98765 11111");
  await staff.getByRole("button", { name: "Save booking" }).click();
  await expect(staff.getByRole("heading", { level: 1, name: `Booking for ${guest}` })).toBeVisible();
  const booking = staff.url();
  await expect(staff.getByText("No payment links yet.")).toBeVisible();

  await staff.getByRole("link", { name: "Make a payment link" }).click();
  await expect(staff.getByRole("heading", { level: 1, name: "Make a payment link" })).toBeVisible();
  await staff.getByRole("button", { name: "Make the link" }).click();
  await expect(staff.getByRole("alert").filter({ hasText: "Please check the following" })).toContainText(
    "Please fill in this field.",
  );
  await expectAccessible(staff);
  await staff.getByRole("textbox", { name: /Amount/ }).fill(`₹${amount}`);
  await staff.getByRole("textbox", { name: /What it covers/ }).fill("December stay");
  await staff.getByRole("button", { name: "Make the link" }).click();

  // Back on the booking: the link waits for payment, ready to send on WhatsApp.
  await expect(staff.getByText(`₹${amount} · Waiting for payment`)).toBeVisible();
  const whatsapp = staff.getByRole("link", { name: "Send on WhatsApp" });
  await expect(whatsapp).toHaveAttribute("href", /^https:\/\/wa\.me\/919876511111\?text=.*rzp\.io/);
  await expectAccessible(staff);

  const link = (await linksAtRazorpay(request)).find((l) => l.amount === paise && l.status === "created");
  expect(link).toBeDefined();
  expect(link!.notify).toEqual({ sms: false, email: false });

  // A message without Razorpay's signature is refused.
  expect((await razorpaySays(request, "payment_link.paid", link!, "not-the-secret")).status()).toBe(401);
  // Razorpay's real message issues the receipt; the same message again changes nothing.
  expect((await razorpaySays(request, "payment_link.paid", link!)).status()).toBe(200);
  expect((await razorpaySays(request, "payment_link.paid", link!)).status()).toBe(200);

  await staff.goto(booking);
  await expect(staff.getByText(`₹${amount} · Paid, receipt issued`)).toBeVisible();
  const payments = staff.getByRole("region", { name: "Payments" });
  await expect(payments.getByText(new RegExp(`₹${amount} · .* · Online \\(Razorpay\\)`))).toHaveCount(1);
  await staff.getByRole("link", { name: "See the receipt" }).click();
  const receipt = staff.getByRole("article", { name: /^Receipt SB\/\d{4}-\d{2}\/\d{4}$/ });
  await expect(receipt).toContainText("Online (Razorpay)");
  await expect(receipt).toContainText("pay_StandIn12345");
  await expect(receipt).toContainText(guest);
});

test("an unpaid link can be cancelled, and money for a cancelled booking is flagged, not receipted", async ({ browser, request }, testInfo) => {
  const room = `LC-${testInfo.project.name}`;
  const guest = `Meera Patil ${testInfo.project.name}`;
  const superAdmin = await newPage(browser, testInfo);
  await signInAs(superAdmin, "super@example.org");
  await superAdmin.goto("/en/admin/rooms/types/new");
  await superAdmin.getByRole("textbox", { name: "Name" }).fill(`Link cancel ${testInfo.project.name}`);
  await superAdmin.getByRole("button", { name: "Save room type" }).click();
  await superAdmin.getByRole("link", { name: "Add a room", exact: true }).click();
  await superAdmin.getByRole("textbox", { name: "Room number or name" }).fill(room);
  await superAdmin.getByRole("radio", { name: `Link cancel ${testInfo.project.name}` }).check();
  await superAdmin.getByRole("group", { name: "Number of beds" }).getByRole("radio", { name: "1" }).check();
  await superAdmin.getByRole("button", { name: "Save room" }).click();
  await expect(superAdmin.getByRole("listitem").filter({ hasText: `Room ${room}` })).toBeVisible();

  const params = new URLSearchParams({ stayLength: "short", arrival: inIndia(40), departure: inIndia(42) });
  await superAdmin.goto(`/en/admin/bookings/new?${params}`);
  await superAdmin.getByRole("radio", { name: new RegExp(`Room ${room}, bed A`) }).check();
  await superAdmin.getByRole("textbox", { name: "Guest's name" }).fill(guest);
  await superAdmin.getByRole("textbox", { name: "Phone number for this stay" }).fill("98765 22222");
  await superAdmin.getByRole("button", { name: "Save booking" }).click();
  await expect(superAdmin.getByRole("heading", { level: 1, name: `Booking for ${guest}` })).toBeVisible();
  const booking = superAdmin.url();

  // Different amounts at each screen width, so each test finds its own links at Razorpay.
  const [first, second] = testInfo.project.name === "phone" ? ["1,111", "2,222"] : ["3,333", "4,444"];
  const paise = (amount: string) => Number(amount.replace(",", "")) * 100;
  const makeLink = async (amount: string) => {
    await superAdmin.goto(`${booking}/payment-link`);
    await superAdmin.getByRole("textbox", { name: /Amount/ }).fill(amount);
    await superAdmin.getByRole("button", { name: "Make the link" }).click();
    await expect(superAdmin.getByText(`₹${amount} · Waiting for payment`)).toBeVisible();
  };

  await makeLink(first);
  await superAdmin.getByRole("listitem").filter({ hasText: `₹${first}` }).getByRole("button", { name: "Cancel the link" }).click();
  await expect(superAdmin.getByText(`₹${first} · Cancelled`)).toBeVisible();
  const cancelled = (await linksAtRazorpay(request)).find((l) => l.amount === paise(first));
  expect(cancelled?.status).toBe("cancelled");

  // The family pays a second link after the booking was cancelled.
  await makeLink(second);
  await superAdmin.getByRole("button", { name: "Cancel the booking" }).click();
  await expect(superAdmin.getByText("Status: Cancelled")).toBeVisible();
  const open = (await linksAtRazorpay(request)).find((l) => l.amount === paise(second));
  expect((await razorpaySays(request, "payment_link.paid", open!)).status()).toBe(200);

  await superAdmin.goto(booking);
  await expect(superAdmin.getByText(`₹${second} · Paid after the booking was cancelled`)).toBeVisible();
  await expect(superAdmin.getByText(/no receipt was issued/)).toBeVisible();
  await expect(superAdmin.getByText("No payments recorded for this booking yet.")).toBeVisible();
  await superAdmin.goto("/en/admin");
  await expect(superAdmin.getByRole("alert").filter({ hasText: "Money arrived through a payment link" })).toBeVisible();
  await expect(superAdmin.getByRole("link", { name: `Open the booking for ${guest}` })).toBeVisible();
  await expectAccessible(superAdmin);
});
