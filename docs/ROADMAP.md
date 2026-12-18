# Snehabandh Website Roadmap

Last updated: 6 December 2026

A website for an NGO in India that supports active senior citizens and offers
them accommodation for short and long stays.

## Decisions made

| Topic | Decision |
|---|---|
| Booking model | Enquiry first, then admin approval. No instant online booking. |
| Languages | English at launch, Marathi next. Build for multiple languages from day one. |
| Scale | About 50 rooms in one facility today. More facilities later, so the data model must support several. |
| Pricing and payments | Stays are paid. At launch, residents pay as they do today (UPI, bank transfer, cash); staff record the payment and the system issues a receipt. Online payment through Razorpay comes in phase 3. |
| Admin users | Up to 10 staff members with basic phone and WhatsApp skills. Admin screens must be very simple, phone-friendly, and step-by-step. |
| Existing assets | No current website. Logos and photographs exist but are not yet available; build with placeholders that are easy to swap. |
| Tax registration | Assumed: the NGO holds 80G and 12A registration, so donation receipts can carry 80G details. Registration numbers to be supplied. |
| Hosting | Vercel's free plan for trying the site. Its terms allow only personal or non-commercial use, so before launch choose between Vercel Pro (about $20/month) and AWS Amplify's free "Basic" plan in Mumbai (needs a test deployment first, as support for this Next.js version is unconfirmed). Cloudflare set aside: the site would need changes. Checked 12 December 2026. |
| Name and domain | The NGO is spelled "Snehabandh". Domain: www.snehabandh.org. A site is already live at that address and the owner is not sure who controls it; ownership must be confirmed before launch. |

## Waiting on

- Logo, brand colours, and photographs to be supplied by the owner.
- 80G and 12A registration numbers and certificate details, for the trust page and receipts.
- Confirm who controls the snehabandh.org domain and its existing website.
  Resend can only send from a snehabandh.org address once the domain is
  verified there.
- For the About and Contact pages: phone numbers, WhatsApp number,
  directions by road and rail, our story and mission, team names and
  roles.
- For the visit form: visiting days and hours, and whether morning,
  afternoon and evening are the right time slots.
- For the home page: a tagline and welcome text, and 2–3 photographs.
- For the Questions page: corrections to the seven draft answers.
- For the Rooms and Daily life pages: room types with descriptions and
  "from" prices, what every stay includes, the list of shared facilities,
  a typical daily schedule, the activity list, and photographs.

## Who uses the site

| User | What they need |
|---|---|
| Visitor (a senior or their family, often adult children living elsewhere) | Understand the NGO, see rooms, check availability, enquire |
| Donor / volunteer | Donate, get a receipt, sign up to help |
| Admin / staff | Manage rooms, bookings, residents, content, payments |
| Resident and family (later phase) | See their stay, bills, and events |

## Functionality

### Visitor side

- Home, About, and trust details (registration, annual reports) to establish credibility.
- Room and facility listings with photos, pricing, and short-stay versus long-stay options.
- Availability check and booking enquiry, which an admin reviews and approves.
- Application form with basic health and emergency-contact details.
- Schedule a visit or tour; WhatsApp and click-to-call buttons.
- Activities and events calendar, photo gallery, testimonials.
- Donation page, volunteer sign-up, contact page with map, FAQ.
- Senior-friendly design: large text, high contrast, simple navigation, mobile-first.

### Admin side

- Room inventory: facilities, room types, individual rooms, amenities, photos, rates,
  and status (available, occupied, under maintenance).
- Booking pipeline: enquiry → reviewed → approved → checked in → checked out,
  shown on an occupancy calendar.
- Resident records: profile, emergency contacts, documents, stay history.
- Payments and receipts for stays and donations.
- Content management for events, gallery, announcements, and pages.
- Roles (super admin, staff), an audit log of who changed what, and a dashboard
  for occupancy, enquiries, and payments.

### Later

- Online payments (Razorpay) and automatic donation receipts.
- Resident and family portal.
- WhatsApp or SMS notifications.
- Waitlist, visitor log, meal planning, staff rota.
- Additional facilities.

## Status

- Phase 0 project setup is done: app skeleton with a placeholder home page in
  the "warm and calm" style, language-ready structure, unit and browser tests
  with accessibility checks, automated GitHub checks, and the Claude setup.
- Still open in phase 0: confirm control of the domain, and receive the
  logo, photographs, and 80G/12A details. The Supabase, Resend and Vercel
  accounts exist.

- Phase 1 is planned in `docs/PHASE-1-PLAN.md` and approved; built and merged (13 December 2026); launch waits on content, the domain and the hosting choice.
  - Step 1 is done (6 December 2026): shared menu (with a "Menu" button on
    phones), footer, page template, and the About and Contact pages. The
    address and email are real (from the public listing, confirmed by the
    owner). Phone and WhatsApp numbers, directions, the story, mission, team, and registration numbers are
    marked placeholders until the owner supplies them.
  - Step 2 is done (6 December 2026): Rooms and facilities (room types with
    "from" prices per day and per month, what is included, shared
    facilities) and Life at Snehabandh (typical day, activities, photo
    gallery). All content on both pages is marked placeholder. The menu now
    has five entries and uses the "Menu" button on phones and tablets.
  - Step 3 is done (12 December 2026). Each enquiry is checked (required
    fields, a phone number of 10 to 15 digits, consent to be contacted),
    saved in the Supabase database in Mumbai, and emailed to the NGO inbox
    through Resend. The database records the consent wording and whether
    the email went out. Enquiries are locked: the public website key can
    neither read nor add them, and staff access comes with staff login in
    phase 2. A sample enquiry went through end to end and was then deleted.
    Settings are listed in `docs/SETTINGS.md`.
  - Step 4 is done (12 December 2026): the "Enquire about a stay" and
    "Book a visit" forms, both in the menu. Mistakes are listed in plain
    words at the top of the form and nothing typed is lost; if sending fails
    the visitor is asked to try again or call. After sending, a confirmation
    shows the phone number and a WhatsApp button with the details typed in
    (both placeholders until the numbers are supplied). Visit requests are
    saved in a second locked table. Spam is caught by a hidden field. Browser
    tests use a stand-in for Supabase and Resend, so they never touch real
    data. Visit times offered: morning, afternoon, evening; up to 10 people.
  - Step 5 is done (12 December 2026): the home page (welcome, buttons to
    enquire and book a visit, phone and WhatsApp, what we offer, rooms and
    daily life highlights) and a "Questions" page with seven draft answers.
    Every draft answer is marked "to be checked", and facts not yet known
    are written as "[To be confirmed: ...]". The menu now has eight items.
  - Step 6 is half done (12 December 2026): search-engine basics. Every
    page has a title, a short description and its main address; search
    engines get a sitemap (www.snehabandh.org/sitemap.xml) and a robots
    file; shared links show the page title and description. Each page
    already lists its language versions, ready for Marathi.
  - Test site live (12 December 2026) at snehabandh.vercel.app on
    Vercel's free plan (team "Snehabandh", project "snehabandh"), with
    enquiries handled in Mumbai. The secret keys and receiving inbox are
    entered (Production only), and on 13 December 2026 a test enquiry sent
    through the live site was saved and its email alert reached the owner's
    inbox (the test was then deleted). Waiting on the owner: give Vercel's
    GitHub app access to the repository so each change deploys itself.
  - Next: the launch. The paid hosting choice is made before launch (see
    "Hosting" above). Launch also needs control of the snehabandh.org
    domain. The site address used for search engines is set in
    `src/content/site.ts` and must change if the domain does. The
    temporary Supabase access token can be deleted now.
- Phase 2 (staff tools) is planned in `docs/PHASE-2-PLAN.md` and approved
  (13 December 2026).
  - Step 1 is built (13 December 2026): staff sign in with Google at
    /en/admin; only people on the staff list get in (Supabase refuses any
    other account before it is created). Super admins add staff, change
    roles and remove access on the "Staff" screen, and read every change on
    the "Change log" screen. The database enforces all of this, and the
    rules are tested. Waiting on the owner: the Google setup and the first
    super admin's Gmail address.
  - Step 2 is built (14 December 2026): the "Rooms" staff screen lists room
    types with their "from" prices, and each room with its beds (A, B, C…).
    Super admins add and change room types and rooms; anyone on the staff
    can mark a room as under maintenance. The public Rooms page and the
    enquiry form show the room types staff entered (the placeholders until
    there are any). Nothing is ever deleted, only taken out of use, and
    every change is in the change log.
  - Step 3 is built (14 December 2026): the "Inbox" staff screen lists stay
    enquiries and visit requests that need attention, with one-tap Call and
    WhatsApp buttons. Staff add notes (kept, never edited) and mark what
    happened: an enquiry is reviewed, approved or declined (with an optional
    private reason); a visit is confirmed, visited or cancelled. "Today"
    shows how many new ones are waiting. Status changes are in the change
    log without the visitor's personal details.
  - Step 4 is built (14 December 2026): from an approved enquiry (or on its
    own), staff choose the dates, pick from the beds that are free for every
    night, and save a booking. Each booking has Call, WhatsApp, Check in,
    Check out and Cancel buttons; checking out early frees the bed from that
    night. The "Calendar" shows every bed night by night, and "Today" shows
    arrivals, departures, guests staying tonight and beds free tonight. The
    database itself refuses two bookings for the same bed on the same night.
  - Step 5 is built (14 December 2026): on a booking, staff choose "Record a
    payment" (amount, UPI, bank transfer or cash, reference, date, payer)
    and the database issues the next receipt number for the financial year,
    e.g. SB/2026-27/0001. The receipt opens ready to "Save as PDF or print"
    and share on WhatsApp. Receipts are never edited; a super admin cancels
    a wrong one with a reason and staff record it again. The "Payments"
    screen lists recent receipts and the total received this month. Waiting
    on the owner: the trust's legal name, PAN and registration number for
    the receipt, confirmation of the "SB" prefix, and whether the
    accountant says stay receipts need GST details.
  - Step 6 is built (14 December 2026): a "Website" screen where staff
    change the phone, WhatsApp and email, visiting hours, directions, the
    home welcome text, story and mission, the questions and answers, team
    members, and photographs (home page, gallery, each room type, team).
    Photos are shrunk on the phone before upload and stored in Supabase.
    Anything not yet filled in keeps showing the placeholder. Phase 2 is
    fully built and waits for the owner's Google setup and merge.
  - Review of phase 2 (14 December 2026), with the owner's decisions: a
    bed or room with a guest booked cannot be taken out of use or put under
    maintenance; a guest is checked in only from their arrival day; no
    payment is recorded for a cancelled booking; a receipt keeps the stay it
    was issued for; impossible dates are refused with a plain message.
  - Decided so far: Sign in with Google, beds rather than whole rooms,
    receipts shared as PDF, staff edit all public content.
- A draft privacy notice (`/en/privacy`, linked from the footer) is built,
  marked "Draft – to be approved by Snehabandh". Waiting on the owner: approve
  the wording (ideally with a lawyer) and name a grievance officer. The draft
  says enquiries are kept up to one year; since 16 December 2026 the database
  removes enquiries and visit requests a year after they arrive, every night.
- Phase 4 part 1 (public Events page, volunteer sign-up) is planned in
  `docs/PHASE-4-PLAN.md`, approved on 16 December 2026. Step 1 (Events page,
  staff event screens, event photos) is built and its database change is live.
  Step 2 (Volunteer page and form, email alert, Volunteers in the staff Inbox
  and on Today, removal a year after the stage last changed unless active) is
  built and its database change is live (17 December 2026).
  Step 3 (Marathi for both pages, and Help topics for events and volunteers,
  including asking before showing anyone's face in a photograph) is built.
- Phase 4 part 2 (Reports screen for super admins: beds used, money received,
  enquiries to stays, volunteers and events, 12-month chart, spreadsheet
  download) is planned in `docs/PHASE-4-REPORTS-PLAN.md`, approved and built on
  17 December 2026; its database change is live.
- Accounts (donations with 80G receipts, vendor bills and expenses with
  receipt scanning, salaries and payslips, cash book and bank matching, hand-over
  to the accountant) are described in `docs/ACCOUNTS-PRD.md`, drafted on
  18 December 2026 and approved the same day. Step 1 (cash boxes and bank
  accounts, kinds of money, the Accounts staff mark, cash books with running
  balances, money in, moving money between accounts, stay payments flowing in)
  is built; its database change is live. It starts with an example cash box
  and bank account and a ₹10,000 approval limit, which a super admin changes in
  Accounts settings. Step 2 (bills and expenses with a private bill photo,
  unpaid bills and part payments, payments above the limit approved by another
  super admin, "Send a bill" for other staff into the Accounts inbox, a warning
  for a bill recorded twice, bill payments in the cash book) is built; its
  database change is live. Step 5 (salaries: employees whose pay only a super
  admin sets, the month's salaries with deductions from the accountant,
  advances recovered from later salaries, printable payslips, overtime above
  the set pay approved by another super admin) is built; its database change
  is live. Step 6 (balances and hand-over: cash counts with a note for any
  difference, bank statements added as CSV files and paired with recorded
  lines, closing a month so nothing in it can change, and a zip for the
  accountant with the spreadsheets and bill photos) is built; its database
  change is live. Steps 3 (receipt reading) and 4 (donations) wait for the
  reading service account and the 80G details and Razorpay.
- Phase 3 (residents and money) is planned in `docs/PHASE-3-PLAN.md`,
  approved on 14 December 2026. Step 1 (resident records: list, page,
  emergency contacts, consent, stays, care staff mark) and step 2 (health
  notes: doctor, medicines, allergies, care needs; care staff and super
  admins only) are built; their database changes are live. Step 3 (a resident's
  own data: printable copy, removal on request, a list of residents past the
  1-year keeping period; super admins only) is built and its database change
  is live; the 1-year period, printable copy and keeping the name for the
  accounts are defaults the owner can change. Step 4 (Razorpay payment links:
  staff make a link on a booking and send it on WhatsApp; the receipt is
  issued by itself, once, when Razorpay confirms payment; money for a
  cancelled booking is flagged on Today) is built and its database change is
  live, but stays switched off until the owner opens a Razorpay account and
  the keys are entered. Step 5 (the public site in Marathi) is built as a
  draft: a "मराठी" link at the top of every page, a draft notice, and hidden
  from search engines until a Marathi speaker has checked it. Text staff
  type on the Website screen still shows in English on the Marathi pages.
  Waiting on the owner: check the draft consent wording
  residents agree to, and mark care staff. Decided: resident records with contacts, health
  notes and consent (no ID copies); a care staff role for health notes;
  Razorpay payment links for stays; Marathi drafted by Claude and checked by
  a volunteer.

## Phases

| Phase | Scope | Rough effort |
|---|---|---|
| 0. Foundations | Confirm open questions, gather content and photos, register domain, set up the project, tests, and automated checks | 1 week |
| 1. Public site | Informational pages, room listings, enquiry and visit forms, accessible design, English with Marathi-ready structure | 2–3 weeks |
| 2. Admin core | Staff login and roles, room inventory, enquiry and booking pipeline, occupancy calendar, manual payment recording with receipts, content editing | 3–4 weeks |
| 3. Residents and money | Resident records, Razorpay online payments, Marathi translation | 3 weeks |
| 4. Engagement | Events, volunteers, notifications, reports, resident and family portal, multi-facility support in the admin screens | Ongoing |

Phases 1 and 2 together are the minimum useful launch.

## Technology

| Layer | Choice | Why |
|---|---|---|
| Application | Next.js (TypeScript) with Tailwind CSS | One codebase for the public site and admin, good search visibility, built-in multi-language routing |
| Database, login, file storage | Supabase (PostgreSQL), Mumbai region | Covers authentication and photo/document storage; keeps resident data in India |
| Hosting | Vercel (AWS Amplify in Mumbai as the alternative) | Free plan for trying the site; a paid plan or Amplify before launch (see "Hosting" decision); preview link for every change |
| Payments | Razorpay | Supports UPI and has NGO pricing |
| Email | Resend | Simple transactional email; WhatsApp Business API can follow later |

Alternative considered: a single Indian virtual server running everything.
It is cheaper at scale but needs someone to maintain the server, so it only
makes sense if the NGO has technical staff.

## Compliance

Resident health and identity data falls under India's Digital Personal Data
Protection (DPDP) Act. Consent wording, access controls, the audit log, and
data location must be designed in from phase 2 rather than added later.

## Quality approach

- Automated tests for booking and room-availability rules, plus end-to-end
  tests of the main visitor and admin journeys.
- Automated checks on every change: type checking, linting, tests, and
  accessibility checks.
- Every change is reviewed through a preview link before it goes live.
- Error monitoring and database backups from the first production release.

## After phase 3 (16 December 2026)

- Built without needing the owner's input: nightly removal of enquiries and
  visit requests after a year; a stuck online payment link is cancelled at
  Razorpay; "Change dates" on a booking (early arrival, longer stay); a Help
  page for staff; `docs/LAUNCH-CHECKLIST.md`; and fixes from a careful review
  of phase 3.
