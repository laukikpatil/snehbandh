# Snehabandh website

Website for Snehabandh, an NGO in India that supports active senior citizens
and offers short and long stays. Domain: www.snehabandh.org. The name is
spelled **Snehabandh**; the repository name `snehbandh` is an old spelling and
must not appear in the product.

Scope, phases, and decisions are in `docs/ROADMAP.md`. Read it only when
planning new work; update it when a decision changes.

## Working with the owner

- Ask every decision as an interactive question (AskUserQuestion), with the
  recommended option first and marked "(Recommended)". Never ask open-ended
  questions in plain chat text.
- The owner does not read code. Explain in plain language what changed and
  what they can see or click to check it.
- Do not open a pull request unless asked.

## Project map

| Path | What lives there |
|---|---|
| `src/app/[lang]/` | Pages and layouts (every page is under a language) |
| `src/components/` | Shared interface pieces |
| `src/content/site.ts` | Site address and the list of pages (menu, footer and sitemap all use it) |
| `src/content/organisation.ts` | Phone, WhatsApp, email, registration numbers (empty values show as placeholders) |
| `src/content/rooms.ts` | "From" prices per room type (empty values show as placeholders) |
| `src/lib/enquiry.ts` | Enquiry rules |
| `src/lib/enquiries/`, `src/lib/visits/` | Checking, saving and emailing each enquiry or visit request (`submitEnquiry`, `submitVisit`) |
| `src/lib/forms/`, `src/components/forms/` | Shared form handling and form pieces (fields, error box, confirmation) |
| `src/lib/email/` | Email text and sending (Resend) |
| `src/app/[lang]/(site)/` | Public pages (menu and footer) |
| `src/app/[lang]/admin/`, `src/components/admin/` | Staff screens (sign-in with Google, Today, Inbox, Bookings, Residents, Calendar, Payments, Accounts, Rooms, Website, Staff, Change log, Reports, Help) |
| `src/lib/staff/`, `src/lib/supabase/` | Who is signed in, roles, staff list, change log wording; Supabase connections |
| `src/lib/inbox/` | Enquiry and visit stages, notes, staff reads and status changes |
| `src/lib/bookings/` | Booking form rules, who is in which bed each night (calendar, Today), staff reads and changes |
| `src/lib/payments/` | Payment form rules, receipts: staff reads, recording and cancelling; Razorpay payment links (`razorpay.ts`, `paymentLinks.ts`) and their signed messages (`src/app/api/razorpay/webhook/`) |
| `src/lib/content/` | Website text, questions, team and photos that staff edit, and the cached public read (`siteContent()`) |
| `src/lib/residents/` | Resident records and health notes (care staff only): form rules, staff reads and saves |
| `src/lib/accounts/` | Accounts (cash boxes, bank accounts, kinds of money, money in, transfers, cash books, bills and their payments, approvals, the accounts inbox and bill photos, employees, salaries, advances and payslips, cash counts, bank statements, closing a month and the accountant's hand-over) for super admins and accounts staff: form rules, reads and saves |
| `src/lib/reports/` | Monthly report totals for super admins (Reports screen and spreadsheet download) |
| `src/lib/rooms/` | Room types, rooms and beds: form rules, staff reads and saves, the public room list |
| `src/test/testDatabase.ts` | In-memory Postgres with all migrations, for testing database access rules |
| `src/lib/seo.ts` | Page titles, descriptions, main addresses and sitemap entries for search engines |
| `supabase/migrations/` | Database changes; how they are applied is in `supabase/README.md` |
| `docs/SETTINGS.md` | Settings and secret keys the site needs, in plain language |
| `docs/LAUNCH-CHECKLIST.md` | Go-live steps in order: content, accounts, domain, email, payments, final phone test |
| `src/i18n/` | Languages: `config.ts` (Marathi is a draft until checked), `dictionaries/en.json` (all user-facing text), `dictionaries/mr.json` (Marathi for the public pages; missing keys fall back to English) |
| `src/proxy.ts` | Redirects addresses without a language to `/en` |
| `src/app/globals.css` | Brand colours and base text size |
| `e2e/` | Browser tests (Playwright + axe), run at phone and desktop width; `e2e/support/` stands in for Supabase (including Google sign-in) and Resend |
| `src/**/*.test.ts` | Unit tests (Vitest), next to the code they test |
| `.claude/rules/` | Detailed rules, loaded automatically for matching files |

Stack: Next.js 16 (TypeScript, App Router), Tailwind CSS 4, Zod. Planned:
Supabase (Mumbai), Vercel, Razorpay, Resend. Do not add a framework, database,
or paid service without asking.

## Commands

| Command | Purpose |
|---|---|
| `npm run check` | Everything below, in order. Run before saying work is done. |
| `npm run typecheck` | Type check |
| `npm run lint` | Lint |
| `npm test` | Unit tests |
| `npm run test:e2e` | Browser and accessibility tests (builds the site first) |
| `npm run dev` | Local site at http://localhost:3000 |

Output is quiet on success and prints only failures. Do not add verbose flags
or read build output, the lock file, or test report folders.

## Definition of done

1. `npm run check` passes.
2. New business rules (availability, booking status, pricing, permissions)
   have unit tests; new visitor or admin journeys have a browser test with the
   accessibility check.
3. The change was viewed in a browser at phone and desktop width.
4. Never skip, weaken, or delete a test to make checks pass. If a test is
   wrong, say so and ask.

TypeScript is strict: no `any`, no `@ts-ignore` without a comment saying why.
Keep files small and focused so they are cheap to read.
