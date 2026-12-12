# Website settings

Secret keys and addresses are never written into the code. They are entered
as settings ("environment variables") where the site runs: in Vercel for the
live site, and in the Claude cloud workspace while building.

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

## In the Claude cloud workspace

The Resend key is stored as a workspace network secret, not as a variable.
To send real email from the code there, run the command with
`RESEND_API_KEY=proxy-injected NODE_USE_ENV_PROXY=1`; the workspace adds
the real key on the way out.
