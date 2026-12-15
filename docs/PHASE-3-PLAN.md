# Phase 3 plan: residents and money

Status: approved by the owner on 14 December 2026; all 5 steps built; step 4 waits for the Razorpay account, step 5 for a Marathi checker.

Phase 3 adds proper records for the people who stay, lets families pay
online by a link, and opens the public site in Marathi. It builds on the
phase 2 staff tools, which must be live first.

## Decisions

| Topic | Decision |
|---|---|
| Resident record | Name, phone and stay history (from bookings), emergency contacts, doctor, medicines, allergies and care needs, and a record of the resident's consent. ID is noted only as its type and last 4 digits (e.g. "Aadhaar ••••1234"); **no copies of ID documents are stored.** |
| Who sees health notes | A new **care staff** mark on a staff member. Super admins and care staff see health notes. Other staff see a resident's name, room and emergency contacts only. |
| Online payments | **Razorpay payment links for stays.** Staff send a family a link on WhatsApp; they pay by UPI, card or netbanking; when Razorpay confirms the payment, the receipt is issued automatically. Donations come in a later phase. |
| Marathi | I translate all public text; a Marathi-speaking volunteer or staff member checks it before it goes live. Staff screens stay in English. |

## What staff and visitors will see

| # | Screen | What it does |
|---|---|---|
| 1 | Residents | A list of current residents (who is staying now), with search by name. Past residents on a second tab. |
| 2 | Resident page | Contacts and stay history for everyone; health notes only for care staff and super admins. One-tap call to the emergency contact. |
| 3 | Make a resident | From a booking, "Add resident details" fills in the name and phone; staff add the rest. The resident's consent is ticked and recorded with its wording and date. |
| 4 | Payment link | On a booking, "Send a payment link": enter the amount; the link opens ready to share on WhatsApp. The booking shows "Link sent", then "Paid" with its receipt. |
| 5 | Resident's data | For super admins: download everything held about one resident, or remove their health notes and contacts when they ask (India's DPDP Act gives them that right). |
| 6 | Marathi site | A "मराठी" switch at the top of every public page; every page, form and message in Marathi; search engines told both versions exist. |

## Build order

1. Resident records: list, resident page, contacts, consent, stay history,
   and the care staff mark on the Staff screen. **Built.**
2. Health notes, readable and changeable only by care staff and super
   admins; changes logged without copying the notes themselves. **Built.**
3. Resident's data: download one resident's data, and remove personal and
   health details on request or after the keeping period (see below). **Built.**
   Defaults chosen while the owner was away (change any of them by asking):
   details kept 1 year after the last stay; the copy is a printable page; on
   removal the name stays on past stays and receipts for the accounts.
4. Razorpay payment links, first in Razorpay's test mode (no real money),
   then live once you approve. **Built**, switched off until the Razorpay keys
   are entered (see `docs/SETTINGS.md`); its database change is live.
5. Marathi public site, marked "draft" until your volunteer has checked it.
   **Built**: every public page, the forms and the privacy notice in Marathi
   (`src/i18n/dictionaries/mr.json`), reached from the "मराठी" link at the top
   of each page, with a draft notice and hidden from search engines. Staff
   screens and staff emails stay in English. To publish it once checked,
   remove "mr" from `draftLocales` in `src/i18n/config.ts`.

Each step ends with screenshots at phone and desktop width, a test link, and
a pull request for the owner to merge.

## Safeguards

- **Health notes are the most protected data on the site.** The database
  itself refuses them to anyone who is not care staff or a super admin, even
  if a screen had a mistake. They never appear in web addresses, emails, the
  change log, or error reports.
- **Consent is recorded.** The exact wording the resident agreed to, the date
  and who recorded it. Withdrawing consent removes the health notes.
- **Data stays in India** (Supabase, Mumbai). Razorpay is an Indian company
  and sees only the payment, not health details.
- **A payment link cannot be faked.** A receipt is issued only when Razorpay's
  signed message confirms the money arrived; a link paid twice still gives
  one receipt.
- **Every change is logged** (who and when), as in phase 2.
- Every new rule (who sees health notes, consent, payment confirmation) gets
  database tests; every new screen gets browser tests with the accessibility
  check at phone and desktop width.

## Needed from the owner

| When | What |
|---|---|
| Before step 1 | Phase 2 live: Google setup done and pull request #2 merged. |
| Step 1 | The consent wording residents agree to. I will draft it in plain English and Marathi for you (and ideally a lawyer) to check. |
| Step 1 | Which staff are care staff. You can mark them yourself on the Staff screen. |
| Step 3 | How long to keep a resident's details after they leave (for example, contacts and health notes 1 year, payment records 8 years for the accounts). Ask your accountant about payment records. |
| Step 4 | A Razorpay account in the trust's name. Opening it needs KYC papers (PAN, registration certificate, bank account) and takes a few days. Razorpay charges about 2% a payment; ask them about NGO pricing. I will give step-by-step instructions and ask for the keys through the secure form. |
| Step 5 | A Marathi-speaking volunteer or staff member to check the translation. |
| Before launch | Supabase's paid plan (about $25 a month) for daily backups, once real resident data is stored. |
