---
name: Sheetmanagement
description: The player's own folder on the music stand, as a calm phone app.
colors:
  bachkreis-gold: "#e6b422"
  bachkreis-gold-deep: "#815c09"
  poster-black: "#0b0b0a"
  rehearsal-paper: "#f4f4f1"
  sheet-white: "#ffffff"
  stand-grey: "#eeede8"
  pencil-line: "#e0ded7"
  ink: "#161512"
  ink-muted: "#625e55"
  ok: "#2a7548"
  warn: "#8f5c0a"
  danger: "#b8342a"
  night-stage: "#0b0b0a"
  night-surface: "#161513"
  night-surface-raised: "#201e1b"
  night-line: "#2c2924"
  night-ink: "#f2eee4"
  night-ink-muted: "#a9a293"
  night-ok: "#4fae78"
  night-warn: "#c98a2c"
  night-danger: "#e8695c"
  night-surface-lifted: "#3a362f"
  scrim: "rgb(0 0 0 / 0.35)"
  calendar-velvet: "#8c1c2b"
  calendar-paper: "#fbf7ec"
typography:
  display:
    fontFamily: "'Barlow Condensed', 'Arial Narrow', ui-sans-serif, system-ui, sans-serif"
    fontSize: "clamp(2.125rem, 1.75rem + 1.6vw, 2.875rem)"
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: "0em"
  headline:
    fontFamily: "'Barlow Condensed', 'Arial Narrow', ui-sans-serif, system-ui, sans-serif"
    fontSize: "clamp(2.5rem, 2rem + 2.4vw, 3.75rem)"
    fontWeight: 700
    lineHeight: 1
  title:
    fontFamily: "ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: "-0.01em"
  body:
    fontFamily: "ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 650
    letterSpacing: "0.07em"
rounded:
  hair: "2px"
  xs: "6px"
  s: "8px"
  control: "12px"
  m: "14px"
  l: "20px"
  pill: "999px"
spacing:
  "1": "4px"
  "2": "8px"
  "3": "12px"
  "4": "16px"
  "5": "24px"
  "6": "32px"
  "7": "48px"
components:
  button-primary:
    backgroundColor: "{colors.bachkreis-gold-deep}"
    textColor: "{colors.sheet-white}"
    rounded: "{rounded.pill}"
    padding: "0 16px"
    height: "40px"
  button-primary-touch:
    backgroundColor: "{colors.bachkreis-gold-deep}"
    textColor: "{colors.sheet-white}"
    rounded: "{rounded.pill}"
    padding: "0 24px"
    height: "44px"
  button-ghost:
    backgroundColor: "transparent"
    textColor: "{colors.ink}"
    rounded: "{rounded.pill}"
    padding: "0 16px"
    height: "40px"
  button-ghost-hover:
    backgroundColor: "{colors.stand-grey}"
  button-small:
    rounded: "{rounded.pill}"
    padding: "0 12px"
    height: "32px"
  card:
    backgroundColor: "{colors.sheet-white}"
    rounded: "{rounded.l}"
    padding: "24px"
  switcher-card:
    backgroundColor: "{colors.sheet-white}"
    textColor: "{colors.ink}"
    rounded: "{rounded.l}"
    padding: "8px 16px 8px 8px"
    height: "64px"
  field-input:
    backgroundColor: "{colors.rehearsal-paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    padding: "9px 12px"
  section-label:
    textColor: "{colors.ink-muted}"
    typography: "{typography.label}"
  tabbar:
    height: "64px"
---

# Design System: Sheetmanagement

<!-- impeccable:design-map -->
Name: Sheetmanagement
Colors: primary: bachkreis-gold #e6b422; neutral: poster-black #0b0b0a; status: ok #2a7548; signature: calendar-velvet #8c1c2b; primary: bachkreis-gold-deep #815c09; neutral: rehearsal-paper #f4f4f1 (+19 more in the sidecar)
Fonts: Barlow Condensed (display, headline); ui-sans-serif (title, body, label)
Type sizes: display clamp(2.125rem, 1.75rem + 1.6vw, 2.875rem), headline clamp(2.5rem, 2rem + 2.4vw, 3.75rem), title 1.125rem, body 1rem, label 0.75rem
Spacing: 1 4px, 2 8px, 3 12px, 4 16px, 5 24px, 6 32px, 7 48px
Radius: hair 2px, xs 6px, s 8px, control 12px, m 14px, l 20px, pill 999px
North Star: "The Stand Folder"
Rules:
- The Folder Tab Rule. The accent marks where to act or where you are: the primary button, the current tab, a concert.
- The Derived Shade Rule. Never put the raw brand colour on the light page as text or as a button fill.
- The Two Voices Rule. The condensed face speaks only in page titles and the story card; the posters' script only in a concert's own title, on its page, on the day itself, in the year's story and in print.
- The Readable Floor Rule. Everything is in rem so the text size setting reaches it.
- The One Scale Rule. Every font size is a token from `src/app.css`, never a literal: `--text-2xs` 0.75, `--text-xs` 0.8125, `--text-sm` 0.875, `--text-md` 0.9375, `--text-base` 1, `--text-lg` 1.125, `--text-xl` 1.25, `--text-2xl` 1.5, `--text-3xl` 2, `--text-4xl` 2.25 (rem), ...
- The Facts Beside, Doing Left Rule. On a two-column detail page the left column is for acting (answering, opening the plan or the lists) and the right column only informs.
- (+1 more)
Elevation:
- Resting: 0 1px 2px rgb(0 0 0 / 0.04), 0 6px 20px rgb(0 0 0 / 0.05)
- Raised: 0 2px 6px rgb(0 0 0 / 0.06), 0 18px 48px rgb(0 0 0 / 0.12)
Don't:
- Don't put a small uppercase label above a page or card title.
- Don't use the condensed display face for buttons, labels or body text.
- Don't put the raw brand colour as text on the light page, or hard-code Bachkreis-Gold outside the preset.
- Don't add thick one-sided colour stripes to cards or chips.
- Don't set readable text below 0.75rem, or in px where it should follow the text size setting.
- Don't nest a shadowed card inside a shadowed card.
- Don't use bouncy or elastic easing.
- Don't write a colour, size or radius as a literal in a component.
Components (25): Buttons, Chips and badges, Navigation, Date block (signature), Piece banner (signature), Story card (signature), Season marks (signature), Answer dock (signature), Facts card, Status band, Concert switcher, Part count, Choice chips, Timeline, Route, Folding lists, Calendar month (signature), Primary Button, Secondary Button, Ghost Button (+5 more in DESIGN.md)
Map: src/app.css
Map: src/lib/branding.ts
Map: src/lib/components/CalendarView.svelte
Full: .impeccable/design-full.md (read a section when you need its detail)
