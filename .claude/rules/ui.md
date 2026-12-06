---
paths:
  - "src/app/**"
  - "src/components/**"
  - "src/i18n/**"
  - "e2e/**"
---

# Screens and text

Visitors are seniors and their families; staff are basic phone and WhatsApp
users. Every screen, public or admin, must be usable without training.

- WCAG 2.1 AA. Base text is 18px (set in `globals.css`); never go below it for
  body text. Tap targets at least 48px (`min-h-12`). Visible focus states,
  full keyboard use, a label on every form field.
- Mobile-first. Check every screen at phone width and desktop width.
- Colours come only from the theme tokens in `src/app/globals.css` (cream,
  sand, ink, leaf, saffron). Saffron is decoration only: it fails contrast as
  text or as a background for white text.
- No user-facing text in components. Add it to
  `src/i18n/dictionaries/en.json` and read it through `getDictionary`.
  English is the source of truth for dictionary keys.
- Error messages are plain language and say how to fix the problem. Forms keep
  the user's input when submission fails. Every screen has loading, empty, and
  error states.
- Logo and photographs are placeholders until the owner supplies them; keep
  them easy to swap.
- Every new journey gets a Playwright test in `e2e/` that includes the axe
  accessibility check (copy the pattern in `e2e/home.spec.ts`).
