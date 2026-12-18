# Phase 4 plan, part 1: events and volunteers

Status: approved by the owner on 16 December 2026; all three steps built (17 December 2026).

Phase 4 ("Engagement" in `docs/ROADMAP.md`) is planned in parts. This first
part adds a public Events page and a volunteer sign-up form. Both are free to
run and need nothing set up outside the website. Later parts (reports, the
family portal, notifications, donations, more than one home) get their own
plans.

## Decisions

| Topic | Decision |
|---|---|
| Who sees events | A **public Events page**: upcoming events first, then past events with photos. Staff add, change and remove events. |
| Joining an event | Each event shows **Call** and **WhatsApp** buttons, with the event's name already filled into the WhatsApp message. No sign-up list to keep. |
| Volunteer form | **Basics only**: name, phone, email (optional), how they would like to help (tick boxes: teaching or talks, outings, health camps, driving, events, other), when they are free, a short message, and agreement to the privacy notice. |
| Where sign-ups go | **Email plus the staff Inbox**, like enquiries: an email to the enquiry inbox, and an Inbox entry with Call, WhatsApp, notes and stages: New, Contacted, Active volunteer, Not going ahead. |
| Keeping period | A sign-up is removed automatically one year after staff last changed its stage, unless it is marked as an active volunteer. Active volunteers are kept until a staff member marks them "Not going ahead"; then the one-year clock starts. The privacy notice is updated to say so. |

## What visitors and staff will see

| # | Screen | What it does |
|---|---|---|
| 1 | Events (public) | Upcoming events as cards: title, date and time, place, a short description, a photo, and Call / WhatsApp buttons. Past events below, newest first, with photos. A friendly message when nothing is planned. Linked from the menu and the home page. |
| 2 | Events (staff) | On the "Website" screen: add an event (title, date, start and end time, place, description, photo), change it, cancel it (it then shows "Cancelled" on the public page), or remove it. Every change goes in the change log. |
| 3 | Volunteer (public) | A "Volunteer with us" page: why volunteers matter, the form, and a confirmation screen with your phone number. Linked from the menu and the footer. |
| 4 | Volunteers (staff) | In the Inbox, a "Volunteers" tab next to enquiries and visits: open one, call or WhatsApp them, add notes, change the stage. |
| 5 | Marathi | The Events and Volunteer pages and the form in Marathi too, marked as a draft like the rest of the Marathi site. |

## Build order

1. Events: database table with staff-only changes, the public Events page,
   staff add/change/cancel screens, photo upload (same as other website
   photos), home page and menu links. **Built**; its database change is live. The
   Marathi text for the Events page was added in this step too, because the
   checks require every public page in both languages.
2. Volunteers: the form with server checks and the same hidden spam trap as
   the enquiry form, the email to the inbox, the Inbox tab with stages and notes,
   automatic removal after a year, privacy notice update.
3. Marathi text for both, and the staff Help page updated with two new topics.

Each step ends with screenshots at phone and desktop width, a test link, and
a pull request for the owner to merge.

## Safeguards

- Volunteers' details are readable only by signed-in staff; the database
  refuses everyone else. They never appear in web addresses or the change log.
- The volunteer form is checked on the server and has the same hidden spam
  trap as the enquiry form.
- Event photos should not show residents' faces without their agreement.
  The staff Help page will say so.

## Needed from the owner

- Nothing to start building.
- Before launch: a few real events (or ideas) and photos, the list of ways to
  help if the tick boxes above are not right, and who at Snehabandh answers
  new volunteers.
