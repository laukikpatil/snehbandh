# Phase 4 plan, part 2: reports for staff

Status: approved by the owner on 17 December 2026; all three steps built the same day, and its database change is live.

A new **Reports** screen in the staff area shows, month by month, how full the
home was, the money received, how enquiries turned into stays, and volunteer
and event activity. It uses only data the website already holds, and costs
nothing to run.

## Decisions

| Topic | Decision |
|---|---|
| Who sees reports | **Super admins only.** Other staff do not see the Reports link, and the database refuses them. |
| What it shows | **Beds used**, **money received**, **enquiries to stays**, and **volunteers and events** (all four chosen by the owner). |
| How to look at it | **A screen plus a download.** The screen shows the chosen month and a small chart for the last 12 months. The download is a spreadsheet file (opens in Excel or Google Sheets) for the accountant or trustees. |

## What the report shows for a month

| Section | Numbers |
|---|---|
| Beds used | Nights used out of nights available, as a percentage. Split into short stays and long stays. Beds marked out of use or under maintenance are not counted as available. |
| Money received | Total received, split by cash, UPI, bank transfer and online payment link. Cancelled receipts are left out. Counted by the day the money was paid. |
| Enquiries to stays | Stay enquiries received, visit requests received, and how many of that month's enquiries have become a booking (as a number and a percentage). Only the last 12 months can be shown, because older enquiries are removed under the privacy notice. |
| Volunteers and events | New volunteer sign-ups, volunteers currently marked active, and events held (cancelled events left out). |

The 12-month chart shows beds used and money received, with the same numbers
in a table beneath it for anyone who cannot see the chart.

## Build order

1. The numbers: database reads that add everything up month by month for
   super admins only, with unit tests that check the totals on sample stays,
   receipts and enquiries (including cancelled receipts, cancelled bookings,
   beds out of use and stays that cross a month's end).
2. The Reports screen: month picker, the four sections, the 12-month chart and
   table, loading, empty and error states, and a browser test with the
   accessibility check.
3. The download, a Help page topic, and screenshots at phone and desktop
   width.

Each step ends with checks passing and a pull request for the owner to merge.

## Safeguards

- Reports show totals only: no names, phone numbers, health or ID details.
- Only super admins can read them; the database checks this, not just the
  screen.
- Nothing is stored that was not stored before, so the privacy notice does
  not change.

## Needed from the owner

- Nothing to start building.
- Later, if useful: which numbers the trustees or accountant want in the
  download, so the columns match what they already use.
