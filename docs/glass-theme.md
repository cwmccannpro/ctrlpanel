# Glass theme

Settings → Theme → **Glass**. A light theme in the style of the Payrix SaaS mobile
finance dashboard (Jack R.): solid white content cards on a vivid colour-field
backdrop, with frosted glass saved for the chrome that floats over it.

## Why glass needs this much help
A blur only shows when it blurs something with colour and shape. The first version
had pale, smooth gradients behind chrome that sat *beside* the content, so nothing
ever passed under the glass and the 22px blur changed nothing you could see. The
rules below exist so the frost is always over something.

## The rules
1. **Content is solid.** Cards, the dashboard sheet, modals, tables and lists sit on
   opaque `--bg-surface` (white) with a soft shadow. Never put data on glass. The
   app-wide glass (`glass.css`) reads `--sheet-fill`; the theme
   points it at white so every sheet stays solid. The one exception is the owner's own
   choice: Settings → Appearance → Glass translucency above 50% thins the sheets, down to
   32% white over a stronger blur at 100%.
2. **Glass is for chrome only.** Sidebar, topbar, the search pill, the Master
   Controller dock, the command palette and toasts. Recipe: `--glass-fill` (white 40%)
   + `backdrop-filter: blur(24px) saturate(180%)` + a 1px white edge + `--glass-shadow`
   (lit top edge, faint dark bottom edge, soft drop). Surfaces you read from
   (palette, toasts, phone drawer) use `--glass-fill-strong` (72%). The sidebar frosts
   a `::before` layer, not itself, so its fixed flyouts stay relative to the viewport.
   Exception: single-number tiles (`.card.stat-card`, `.projects-kpis`) may be glass.
3. **Something must pass under the glass.** On desktop (≥761px) the topbar is laid
   over `.app-content` (content padding-top 94px = 76px bar + the usual gap), so cards
   scroll beneath it, and the sidebar is an inset floating panel. Skipped while the
   offline banner or bubble navigation is showing.
4. **The backdrop has colour and shape.** With the app-wide glass on, the wallpaper
   picked in Settings (Aurora, Tide, Ember, Dunes… in `glass.css`) is the backdrop.
   For **Ambient**, and when glass is switched to solid, the theme supplies its own:
   saturated radial blobs on `.app-shell`, each parked behind chrome (blue/pink →
   sidebar, violet/sky → topbar, teal → dock), plus a faint SVG noise grain.
5. **Readable text is dark.** Anything a user needs to read uses `--text-primary` or
   `--text-secondary`. Chart legend labels are forced to `--text-secondary`; the swatch
   carries the series colour.
6. **Money colours** are the darker `--green: #047857` / `--red: #dc2626`.
7. **Fallbacks.** No `backdrop-filter` support or `prefers-reduced-transparency`
   → the glass fills go (near) solid white.

All rules are scoped to `:root[data-theme='glass']` at the end of
`src/styles/themes.css`; tokens follow the usual theme contract (tests/themes.test.mjs).
