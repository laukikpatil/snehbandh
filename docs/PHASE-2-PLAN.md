# Phase 2 plan: staff tools

Status: approved by the owner on 13 December 2026; steps 1 to 5 built, waiting for the owner's Google setup. English
only for staff screens; public content stays ready for Marathi.

Phase 2 gives up to 10 staff members simple, phone-friendly screens to run
Snehabandh day to day. Phases 1 and 2 together are the minimum useful launch.

## Decisions

| Topic | Decision |
|---|---|
| Staff sign-in | "Sign in with Google". Only Google accounts that a super admin has added can get in. No passwords to remember. |
| Roles | **Super admin** (the owner and one or two others): everything, plus adding or removing staff, changing rooms and prices, cancelling receipts, and reading the change log. **Staff**: enquiries, visits, bookings, payments and content. |
| Rooms | The system tracks **beds**. Each room has one or more beds; a stay takes one bed. A single room is simply a room with one bed. |
| Booking steps | Enquiry → reviewed → approved → checked in → checked out. An enquiry can also be declined, and a booking cancelled, with a short reason. |
| Receipts | Staff record a payment (UPI, bank transfer or cash) and the system creates a numbered receipt that staff save as a PDF and share on WhatsApp or print. Numbers run per financial year, e.g. SB/2026-27/0001. An issued receipt is never edited: a mistake is fixed by cancelling it and issuing a new one. |
| Staff can edit | Rooms and prices, photographs, contact details and visiting hours, Questions page answers, and the story, team and home page text. |
| Donations | Not in phase 2. Donation receipts with 80G details come with the donation page in a later phase. |
| Resident records | Only what a booking needs: the guest's name and a contact phone, linked to the enquiry. Health details, emergency contacts and documents come in phase 3. |

## What staff will see

| # | Screen | What it does |
|---|---|---|
| 1 | Sign in | One "Sign in with Google" button. |
| 2 | Today | New enquiries and visit requests, today's arrivals and departures, beds free tonight. |
| 3 | Enquiries and visits | A list with the newest first. Open one to call or WhatsApp with one tap, add notes, and move it to reviewed, approved or declined. |
| 4 | Bookings | From an approved enquiry, choose dates and a free bed. Check in and check out with one button each. |
| 5 | Occupancy calendar | Every bed by day, showing who is staying and which beds are free. Easy to read on a phone. |
| 6 | Payments | Record a payment against a booking and open its receipt to share. |
| 7 | Rooms and beds | Room types with "from" prices, rooms, beds and their status (available, occupied, under maintenance). The public Rooms page uses these. |
| 8 | Website content | Edit contact details, photographs, questions and answers, and the story, team and home text. Changes show on the public site within a minute. |
| 9 | Staff (super admin only) | Add or remove staff and choose their role. |
| 10 | Change log (super admin only) | Who changed what, and when. |

Every screen works on a basic phone, with large text, big buttons, one task
at a time, and plain words.

## Build order

1. Staff sign-in, roles, the change log, and an empty "Today" screen.
   **Built; live once the Google setup is done.**
2. Rooms and beds, with prices; the public Rooms page reads from them.
   **Built (14 December 2026).**
3. Enquiries and visits inbox, with notes and status changes.
   **Built (14 December 2026).**
4. Bookings, check-in and check-out, the occupancy calendar, and the full
   "Today" screen. **Built (14 December 2026).**
5. Payments and receipts. **Built (14 December 2026).**
6. Website content editing: contact details, photographs, questions, story,
   team and home text.

Each step ends with screenshots at phone and desktop width, a test link, and
a pull request for the owner to merge.

## Safeguards

- **Only staff can see personal data.** Enquiry, booking and payment details
  are readable only after signing in, and they stay in India (Supabase,
  Mumbai).
- **No double booking.** The database itself refuses two stays on the same
  bed for the same night, even if two staff press the button at once.
- **Every change is logged.** Any change to a booking, room, payment or staff
  account records who made it and when.
- **Personal data is protected.** Collect only what is needed, record consent,
  and never put personal details in web addresses, logs or analytics (India's
  DPDP Act).
- Staff screens are hidden from search engines.
- Every screen gets browser tests at phone and desktop width, including
  accessibility checks. Booking, payment and permission rules get their own
  tests.

## Needed from the owner

| When | What |
|---|---|
| Step 1 | A free one-time Google setup so the "Sign in with Google" button works. I will give step-by-step instructions. |
| Step 1 | The staff list: name, Gmail address, and role (super admin or staff). One super admin is enough to start; others can be added later on screen. |
| Step 2 | The room list: room numbers, type, and beds in each. Staff can also type this in themselves. |
| Step 5 | Receipt details: the trust's legal name and registered address, PAN, the receipt prefix (e.g. "SB"), and whether your accountant says stay receipts need GST details. |
| Before launch | Moving Supabase to its paid plan (about $25 a month). The free plan pauses after a week without visitors and has no daily backups, which is not safe once real resident data is stored. |
