---
name: CTRLpanel
description: A quiet glass control room for work and life
colors:
  background: "#070809"
  surface: "#101215"
  elevated: "#191c20"
  text: "#edf1f5"
  text-secondary: "#adb5bf"
  text-muted: "#828b97"
  accent: "#f52229"
  accent-fill: "#dc1d24"
  on-accent: "#ffffff"
typography:
  body: { fontFamily: Inter, fontSize: 13px, lineHeight: 1.5 }
  title: { fontFamily: Inter, fontSize: 20px, fontWeight: 500 }
  label: { fontFamily: Inter, fontSize: 11px, fontWeight: 500 }
rounded: { sm: 6px, md: 8px, lg: 12px }
---

# Design System: CTRLpanel

## Overview
Glass sheets over one piece of artwork. The artwork gives the app its character, so everything on top stays plain:
neutral text, hairline edges, and one accent. Values above are the default theme. `src/styles/globals.css` and
`src/styles/themes.css` are the source of truth, and the owner can change theme, accent and wallpaper at any time.

## Colors
- **Accent** marks the primary action, the current selection and live state. It is not decoration.
- **Text in a colour** uses `--accent-text`, `--red-text`, `--amber-text`, `--green-text` or `--blue-text`. The raw hues
  (`--accent`, `--red`…) are for fills, borders and charts, because they fail contrast as text in some themes.
- **Text on the accent** uses `--accent-fill` behind `--on-accent`. `accentFill()` in `lib/helpers.js` works the pair out
  for each accent: white on deep ones, dark ink on bright ones such as teal and gold.
- **Glass sheets** are filled by `--sheet-fill` and blurred by a `::before` layer in `glass.css`. Add a new page sheet to
  both lists, never `backdrop-filter` on the sheet itself, which would trap any dialog opened inside it. The owner sets how
  see-through sheets are, from 0 to 100, so check text at both ends.
- **Dividers over glass** are translucent (`--border` is redefined under `.has-glass`). Opaque dark lines turn black there.
- A project's own colour appears in its icon, mixed by `--hue-mix`. Colour is never the only signal.

## Typography
Inter throughout the app, with EB Garamond only for the name and date in the header. Nothing is smaller than 11px.
Labels are sentence case with normal spacing: no small capitals, and no kicker line above a heading. Numbers that
line up use tabular figures.

## Layout
Dense but even: 12 to 14px inside sheets and 10 to 18px between them. Content never touches the edge of its sheet.
Lists and figures sit on a sheet, not straight on the artwork; only page titles, tabs and toolbars do.

## Elevation & Depth
One level of sheet. Do not put a bordered box inside another: separate with a hairline or space. A list that already
has its own sheet on a page drops it inside a dashboard widget.

## Shapes
Buttons and segmented controls are pills over glass. Sheets use `--radius-lg`, and small controls `--radius-sm`.

## Components
- **Buttons:** one `.btn--accent` per view, `.btn` for the rest, `.btn--ghost` inside rows.
- **Calendar events and callouts:** a full tint of their colour with a 1px edge in the same colour.
- **Tabs:** the current tab is primary text with an accent underline and icon.
- **Figures:** a page names each number under it; a dashboard widget shows the number and icon only.
- **Icons:** Tabler, never emoji or text symbols standing in for one. An icon-only button has an `aria-label`.
- **Row that expands and also links:** a real button and a real link side by side, never one inside the other.

## Do's and Don'ts
- Do check a change in Obsidian, Midnight and Light, on a phone, and with the wallpaper on.
- Do write empty states that say what goes there and how to add it.
- Don't mark a rounded box with a thick coloured stripe down one side.
- Don't hide a label on a page to look minimal. That rule is only for dashboard widgets.

Kept on purpose: the springy motion on glass controls, the drawn book spine in Read, and the wide capitals in Drive,
which is read at a glance from a car seat. The public landing page has its own style and is outside these rules.
