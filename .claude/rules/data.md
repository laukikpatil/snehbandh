---
paths:
  - "supabase/**"
  - "src/lib/**"
  - "src/app/**/admin/**"
  - "src/app/api/**"
  - "src/**/actions.ts"
---

# Data, security, and privacy

- Validate all input on the server with a Zod schema, even when the form
  already validates in the browser.
- Database changes only through migration files committed under `supabase/`.
  Every table has row-level security; resident data is never readable without
  a staff login.
- Room availability and booking status changes are enforced in the database
  (constraints or transactions) so two staff members cannot double-book a room.
- Every admin action that changes a booking, resident, room, or payment writes
  an audit log entry (who, what, when).
- Every room, booking, and resident belongs to a facility. There is one
  facility today; more will follow.
- Resident health and identity data falls under India's DPDP Act: collect only
  what is needed, record consent, never log it, never put it in URLs or
  analytics.
- Secrets live in environment variables only; never commit them.
