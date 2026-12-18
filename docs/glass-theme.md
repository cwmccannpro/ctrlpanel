# Glass theme

Settings → Theme → **Glass**. A light theme in the style of the Payrix SaaS mobile
finance dashboard (Jack R.): solid white content cards on a soft colour-field
backdrop, with frosted glass saved for the chrome that floats over it.

## The rules
1. **Content is solid.** Cards, the dashboard sheet, modals, tables and lists sit on
   opaque `--bg-surface` (white) with a soft shadow. Never put data on glass.
2. **Glass is for chrome only.** Sidebar, topbar, the search trigger ("Ask anything"
   pill), the Master Controller dock, the command palette and toasts. Recipe:
   `--glass-fill` (white 55%) + `backdrop-filter: blur(22px) saturate(180%)` +
   a 1px white edge + `--glass-shadow` (soft drop + inner top highlight).
   Surfaces you read from (palette, toasts, phone drawer) use `--glass-fill-strong` (78%).
3. **Glass needs something to frost.** The backdrop is three faint radial gradients
   (blue, violet, mint) over `--bg-base` on `body`/`.app-shell`.
4. **Readable text is dark.** Anything a user needs to read uses `--text-primary` or
   `--text-secondary`. Pale grey on pale glass is only for de-emphasised, decorative
   series (the Payrix legend pitfall). Chart legend labels are forced to
   `--text-secondary`; the swatch carries the series colour.
5. **Money colours** are the darker `--green: #047857` / `--red: #dc2626` so
   +/− amounts read on white.
6. **Fallbacks.** No `backdrop-filter` support or `prefers-reduced-transparency`
   → the glass fills go (near) solid white.

All rules are scoped to `:root[data-theme='glass']` at the end of
`src/styles/themes.css`; tokens follow the usual theme contract (tests/themes.test.mjs).
