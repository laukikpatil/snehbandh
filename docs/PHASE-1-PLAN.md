# Phase 1 plan: public site

Status: approved by the owner on 6 December 2026; steps 1 to 5 are done and step 6 is half done (search-engine basics built; launch not yet). English only; built so Marathi can be added
without rework.

## Decisions

| Topic | Decision |
|---|---|
| Pages | Eight core pages (below). Donate and Volunteer come in a later phase. |
| Prices | Show "from" prices per room type (per day and per month). |
| Enquiry form | Short form; staff collect health and emergency details later by phone or in person. |
| Staff alerts | Each enquiry is saved in the database and emailed to one shared NGO inbox. The confirmation screen also offers a WhatsApp button with the enquiry details pre-filled. |

## Pages

| # | Page | What it contains | Needed from the owner |
|---|---|---|---|
| 1 | Home | Welcome message, what Snehabandh offers, highlights of rooms and daily life, buttons to enquire and to book a visit, phone and WhatsApp | Tagline, 2–3 photographs |
| 2 | About us | Story and mission, the team, registration and 80G/12A details | Short history, team names and roles, registration numbers |
| 3 | Rooms and facilities | Room types with photographs, what is included, "from" prices, shared facilities (dining, garden, medical support) | Room types, prices, list of facilities, photographs |
| 4 | Life at Snehabandh | Daily routine, activities and outings, photo gallery | Typical daily schedule, activity list, photographs |
| 5 | Enquire about a stay | Short form: name, phone, who the stay is for, short or long stay, preferred dates, room type, message. Confirmation screen with phone number and WhatsApp button | Shared inbox address, WhatsApp number |
| 6 | Book a visit | Form: name, phone, preferred date and time of day, number of visitors. Same confirmation pattern | Visiting days and hours |
| 7 | Contact | Address, map, phone, WhatsApp, email, how to reach by road and rail | Address, phone numbers, directions |
| 8 | FAQ | Common questions: who can stay, minimum and maximum stay, meals, medical care, visitors, payment | Answers (a draft will be provided for correction) |

Every page has the shared header (logo, menu, phone number) and footer
(address, registration line, links).

## Build order

1. Shared menu, footer, and page template; Contact and About (text only). **Done, with placeholder content.**
2. Rooms and facilities; Life at Snehabandh with gallery. **Done, with placeholder content.**
3. Database for enquiries (Supabase, Mumbai) and email (Resend). **Done.**
4. Enquiry and visit forms with confirmation screen and WhatsApp button. **Done.**
5. Home page assembled from the finished parts; FAQ. **Done, with placeholder content and draft answers.**
6. Search-engine basics (titles, descriptions, sitemap), then launch on
   www.snehabandh.org. **Search-engine basics done; test site live at
   snehabandh.vercel.app; launch waiting for the domain and the hosting
   plan choice.**

Until real content arrives, pages use clearly marked placeholder text and
images, so nothing invented is mistaken for fact.

## Safeguards

- Forms are checked on the server, protected against spam, and keep what the
  visitor typed if sending fails.
- Enquiry details are personal data: stored in India, visible only to staff,
  with a short consent line on each form.
- Every page and both forms get browser tests at phone and desktop width,
  including accessibility checks.

## Accounts the owner needs to create

- Domain registration for snehabandh.org.
- Supabase (database) and Vercel (hosting): free tiers are enough to start.
- Resend (email): free tier is enough to start.
- A shared NGO email inbox and a WhatsApp Business number.
