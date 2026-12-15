# Website settings

Secret keys and addresses are never written into the code. They are entered
as settings ("environment variables") where the site runs: in Vercel for the
live site, and in the Claude cloud workspace while building.

## Where to enter them on Vercel

Vercel team "Snehabandh" → project "snehabandh" → Settings → Environment
Variables. Tick both "Production" and "Preview". After adding or changing a
setting, redeploy (Deployments → latest → Redeploy) so the site picks it up.

Already entered: `SUPABASE_URL` and `EMAIL_FROM`. The owner enters the two
secret keys and `ENQUIRY_INBOX`.

The Mumbai region ("bom1") is set in `vercel.json`, so every deployment
handles enquiries in India next to the database; nothing to set in the
dashboard. `.vercelignore` keeps local secret files out of uploads.

## Email (Resend)

| Setting | What to enter | Secret? |
|---|---|---|
| `RESEND_API_KEY` | A Resend API key with "Sending access" only | Yes |
| `ENQUIRY_INBOX` | The NGO's shared inbox, which receives every enquiry | No |
| `EMAIL_FROM` | The sender shown on alerts, e.g. `Snehabandh website <website@snehabandh.org>` | No |

Until the snehabandh.org domain is verified in Resend:

- `EMAIL_FROM` must be `Snehabandh website <onboarding@resend.dev>`.
- Resend only delivers to the email address the Resend account was created
  with, so `ENQUIRY_INBOX` must be that address.

If any of the three is missing, the site does not try to send. It records
"Email not sent" in its log (without the visitor's details) and the enquiry
is still kept once the database is in place.

## Database (Supabase)

| Setting | What to enter | Secret? |
|---|---|---|
| `SUPABASE_URL` | `https://hbpofutiimxwgwtuugzw.supabase.co` | No |
| `SUPABASE_SECRET_KEY` | The project's secret key (starts with `sb_secret_`), from Project Settings → API Keys | Yes |
| `SUPABASE_PUBLISHABLE_KEY` | The project's publishable key (starts with `sb_publishable_`), same page. Used for staff sign-in; the database's own rules decide what each staff member may see | No |

The secret key lets the website's server save enquiries. It must never be
shown in a web page or shared. Visitors' browsers never receive it.

If the database cannot be reached but the email alert goes through (or the
other way round), the visitor is still told their enquiry was sent, because
it reached the NGO. Only when both fail is the visitor asked to try again or
to phone instead.

## Staff sign-in (Google through Supabase)

Set in Supabase, not in Vercel:

- Authentication → Sign In / Providers → Google: switched on, with the
  Client ID and Client secret from Google Cloud (project "Snehabandh",
  client "Snehabandh website"). Email sign-up is switched off.
- Authentication → URL Configuration: site address
  `https://snehabandh.vercel.app`; allowed return addresses
  `https://snehabandh.vercel.app/**`, `https://*-snehabandh.vercel.app/**`
  (test links) and `http://localhost:3000/**`. Add the real domain at launch.
- Authentication → Hooks: "Before user created" runs
  `public.hook_before_user_created`, which refuses any Google account that
  is not on the active staff list.

In Google Cloud the client's redirect address is
`https://hbpofutiimxwgwtuugzw.supabase.co/auth/v1/callback`.

**The Google sign-in is in "Testing" mode** (Google Auth Platform →
Audience). Google only publishes it once the site has its own domain and a
privacy policy page. Until then, **every staff member's Gmail address must
be added twice**: on the website's Staff screen, and in Google Cloud under
Google Auth Platform → Audience → Test users (up to 100). Publish the app
there at launch, after which the second step is no longer needed.

## Online payment links (Razorpay)

Payment links stay switched off, and the booking screen says so, until all
three of these are set:

| Name | What it is | Where to find it |
|---|---|---|
| `RAZORPAY_KEY_ID` | Razorpay key id (starts `rzp_test_` in test mode, `rzp_live_` when live) | Razorpay Dashboard → Account & Settings → API Keys |
| `RAZORPAY_KEY_SECRET` | The secret shown once with that key | Same place; keep it secret |
| `RAZORPAY_WEBHOOK_SECRET` | A password you make up when adding the webhook | Dashboard → Account & Settings → Webhooks |

Add the webhook in Razorpay with the address
`https://snehabandh.vercel.app/api/razorpay/webhook` (later
`https://www.snehabandh.org/api/razorpay/webhook`) and tick the events
`payment_link.paid`, `payment_link.expired` and `payment_link.cancelled`.
Start with the test-mode keys (no real money); switch to the live keys only
once the owner has approved a test payment. Changing these needs a redeploy.

## Browser tests only

`RESEND_API_URL` and `RAZORPAY_API_URL` point email and Razorpay at a
stand-in service during browser tests (`e2e/support/stand-in-services.mjs`,
which also stands in for Supabase).
Never set it on the live site.

## In the Claude cloud workspace

The Resend key, the Supabase secret key and a temporary Supabase access
token (for database changes) are stored as workspace network secrets, not
as variables. To reach the real services from the code there, run the
command with `RESEND_API_KEY=proxy-injected SUPABASE_SECRET_KEY=proxy-injected
NODE_USE_ENV_PROXY=1` plus the non-secret settings above; the workspace
adds the real keys on the way out.
