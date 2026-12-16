# Launch checklist

The steps to take the website from the test address
(snehabandh.vercel.app) to www.snehabandh.org with real residents. Do them
in this order; tick each one. Steps marked **Claude** can be done in a
Claude session; the rest need the owner or someone at Snehabandh.

Settings named here are explained in `docs/SETTINGS.md`.

## 1. Decisions and content (weeks before)

- [ ] **Privacy notice approved.** Read `/en/privacy`, ideally with a lawyer.
      Send changes, and the name and phone number of the grievance officer
      (the person who handles privacy complaints). **Claude** removes the
      "Draft" label.
- [ ] **Consent wording approved** (shown on "Add resident details"). **Claude**
      removes its "Draft wording" label.
- [ ] **Real content entered** on the Website screen: phone, WhatsApp, email,
      visiting hours, directions, story and mission, team, questions and
      answers, photographs. Room types and prices on the Rooms screen.
- [ ] **Registration details** sent to Claude: trust's legal name, PAN,
      registration number, 80G and 12A numbers (they appear on the footer
      and receipts).
- [ ] **Marathi checked** by a Marathi speaker. **Claude** makes the changes and
      removes the "draft" notice, so the Marathi pages are offered to search
      engines.
- [ ] **Hosting plan chosen**: Vercel Pro (about ₹1,700 a month) or a test of
      AWS Amplify. Vercel's free plan is for non-commercial use only.

## 2. Accounts (a week before)

- [ ] **Domain:** confirm who controls snehabandh.org and get access to its
      DNS settings (where the domain was bought).
- [ ] **Supabase paid plan** (Pro, about ₹2,100 a month) before any real
      resident is entered: daily backups, and the project is never paused.
- [ ] **Razorpay account** in the trust's name (PAN, registration
      certificate, bank account). Test-mode keys first.
- [ ] **Security:** two-step sign-in on Vercel, Supabase, Resend, Google
      and GitHub; delete the temporary Supabase access token used during the
      build.

## 3. Connect the domain (launch week)

- [ ] In Vercel → project snehabandh → Settings → Domains, add
      `www.snehabandh.org` and `snehabandh.org` (set to redirect to www).
      Vercel shows the DNS records to add at the domain's registrar.
- [ ] Wait until Vercel shows both domains as "Valid".
- [ ] **Claude:** in Supabase → Authentication → URL Configuration, set the
      site address to `https://www.snehabandh.org` and add
      `https://www.snehabandh.org/**` to the allowed return addresses.
- [ ] In Google Cloud → Clients → "Snehabandh website", add
      `https://www.snehabandh.org` to Authorised JavaScript origins.
- [ ] In Google Cloud → Google Auth Platform → Branding, add the home page
      `https://www.snehabandh.org`, the privacy page
      `https://www.snehabandh.org/en/privacy` and the authorised domain
      `snehabandh.org`; then Audience → **Publish app**. After this, new
      staff only need adding on the Staff screen.

## 4. Email from the domain

- [ ] In Resend → Domains → Add domain `snehabandh.org`, add the DNS records
      it shows, and wait for "Verified".
- [ ] In Vercel settings set `EMAIL_FROM` to
      `Snehabandh website <website@snehabandh.org>` and `ENQUIRY_INBOX` to the
      NGO's shared inbox. Redeploy.

## 5. Online payments

- [ ] Add the three Razorpay settings (test keys) in Vercel and the webhook
      `https://www.snehabandh.org/api/razorpay/webhook` in Razorpay (events
      `payment_link.paid`, `payment_link.expired`, `payment_link.cancelled`).
      Redeploy.
- [ ] Test: make a ₹1 link on a test booking, pay it with Razorpay's test
      card or UPI, and check the receipt appears by itself. Then cancel the
      test booking.
- [ ] Switch to the live keys (`rzp_live_…`) and a new webhook secret.
      Redeploy.

## 6. Final phone test (launch day)

On a phone, at www.snehabandh.org:

- [ ] Every page opens, in English and Marathi; photos and prices are real.
- [ ] Send an enquiry and a visit request: both reach the shared inbox and
      the staff Inbox.
- [ ] Tap the phone number and the WhatsApp button: they open the right
      number.
- [ ] "Staff sign in" at the bottom of the page: sign in with Google, and
      see "Today".
- [ ] Make a booking from the test enquiry, check in, record a ₹1 payment,
      save the receipt as PDF; then cancel the receipt and check out.
- [ ] Remove the test enquiry's details, or leave them: they are removed
      automatically after a year.

## 7. After launch

- [ ] Tell search engines: add the site to Google Search Console and submit
      `https://www.snehabandh.org/sitemap.xml`.
- [ ] Monthly (about an hour, **Claude**): update the site's building blocks
      for security fixes and run all the checks.
- [ ] Yearly: renew the domain; review the privacy notice.
