# Snehabandh website

Website for Snehabandh, an NGO in India that supports active senior citizens
and offers short-stay and long-stay accommodation. Target domain:
www.snehabandh.org. The NGO's name is spelled **Snehabandh** (the repository
name `snehbandh` is a historical spelling; do not copy it into the product).

Roadmap, scope, and decisions: `docs/ROADMAP.md`. Read it before planning work,
and update it when a decision changes.

## Working with the owner

- Always ask decisions as interactive questions (the AskUserQuestion tool),
  with a recommended option listed first and marked "(Recommended)". Do not ask
  open-ended questions in plain chat text.
- The owner is not expected to read code. Explain in plain language what
  changed and what they can see or click to check it.
- Do not open a pull request unless asked.

## Users drive the design

- Visitors are seniors and their families. Staff (up to 10) are basic phone and
  WhatsApp users. Both the public site and the admin must be simple,
  mobile-first, and usable without training.
- Accessibility is a requirement, not a polish step: WCAG 2.1 AA, body text at
  least 18px, tap targets at least 48px, high contrast, visible focus states,
  full keyboard use, labels on every form field, plain-language error messages
  that say how to fix the problem.
- No user-facing text hard-coded in components. All text goes through the
  translation files (English first, Marathi next).

## Technology

Next.js (TypeScript, App Router) with Tailwind CSS; Supabase (PostgreSQL, auth,
storage; Mumbai region); hosted on Vercel; Razorpay and Resend in later phases.
Do not add a new framework, database, or paid service without asking.

## Engineering rules

- TypeScript strict mode. No `any`, no `@ts-ignore` without a comment saying why.
- Validate all input on the server with a schema (Zod), even when the form
  already validates in the browser.
- Database changes only through migration files committed to the repository.
  Every table has row-level security; resident data is never readable without
  a staff login.
- Room availability and booking state changes must be enforced in the database
  (constraints or transactions), so two staff members cannot double-book a room.
- Every admin action that changes a booking, resident, room, or payment writes
  an audit log entry (who, what, when).
- Model data for multiple facilities from the start, even though there is one
  today.
- Resident health and identity data falls under India's DPDP Act: collect only
  what is needed, record consent, never log it, never put it in URLs or
  analytics.
- Secrets live in environment variables only; never commit them.
- Handle failure visibly: loading, empty, and error states for every screen;
  forms keep the user's input when submission fails.

## Definition of done

A change is finished only when all of these hold:

1. Type check, lint, and all tests pass.
2. New business rules (availability, booking status, pricing, permissions) have
   unit tests; new visitor or admin journeys have an end-to-end test
   (Playwright), including an automated accessibility check (axe).
3. The change was run in a browser at phone width and desktop width, and the
   result was looked at, not assumed.
4. Never skip, weaken, or delete a test to make checks pass. If a test is
   wrong, say so and ask.

## Commands

To be filled in when the app skeleton is created in phase 0 (dev server, type
check, lint, unit tests, end-to-end tests, database migrations).
