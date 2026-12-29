# CTRLpanel — Project Context for Agents

## Phase A01 outbound pause
- Keep Business outbound delivery disabled pending verification and owner approval. The shared
  `BUSINESS_OUTBOUND_ENABLED` release gate covers email, SMS, review requests and posting Google replies.
  No provider key, saved trigger or browser request may override it. Keep existing waiting work intact.

## Velvet Ox (2026-12-29, branch `velvet-ox`)
- The app shows the name **Velvet Ox**. Only visible text changed: package names, saved settings, the `_CTRLpanel` sheet tab,
  tool prompts, user agents, the web address and the tablet app "CTRLpanel Drive" keep the old one on purpose.
- Needs `migrations/20261229-velvet-ox.sql` (also in the schema) **before** this code is deployed: `studio_videos`,
  `venture_documents`, deal next steps, `context_pages`, `context_suggestions` and their RPCs.
- **Menu** (`lib/velvetNavigation.js`): Dashboard, Today, Ventures, Studio, Life. Knowledge, Room, Car and Settings are icons in the
  top bar (`BarTools`; in the drawer on phones) and "+" is `CaptureMenu`. Old addresses still work.
- **Today** (`pages/Today.jsx`): cards come from the pure `lib/todayActions.js`. A new kind of card needs a rule there and its
  buttons in `actionsFor`, first button = Enter. Every action pushes an undo. Hidden cards: `ui_preferences.todayActions`.
- **Setup** (`pages/Welcome.jsx`, rules in `lib/velvetSetup.js`): new accounts only. Reopening it must never lock anyone out of Today.
- **Knowledge** (`pages/Knowledge.jsx`, model in `lib/ventureContext.js`): one row per venture in `context_pages`, plus You, All ventures
  and All channels. A venture's Knowledge tab and `/context?view=profile` edit the same row. Save only through `saveContextPage`
  (each field sends the value it started from; a clash is error 40001). `contextText()` makes both the preview and what
  `GET /api/knowledge/venture` returns, so never build that text anywhere else, and never include another venture.
  Claude and Codex only suggest (`suggest_rule`): a suggestion waits in Today until the owner saves it.
- **Tabs**: channels and projects choose theirs too (`ui_preferences.projectTabs`, `PROJECT_TAB_TYPES`); `TabsEditor` is shared.
  Never write `.map(describeTab)`: its second argument is the tab types, not an index.
- **Studio** (`pages/Studio.jsx`): channel grid (`lib/channelGrid.js`) and the video board. Nothing here posts by itself.
- **Its own Worker**: https://velvet-ox.cwmccann.pro, `npm run deploy:velvet-ox` (`wrangler.velvet-ox.jsonc`), same database as the live
  CTRLpanel. It has no cron on purpose: two would run every automation twice. `npm run deploy` still targets the old site.
- Not built yet: the desktop worker that makes and posts videos, sending, cold email, invoicing, the minimal dashboard.
- Tests: `tests/velvet.test.mjs`, `tests/velvetKnowledge.test.mjs`.

## Public landing page (2026-12-29)
- `/` for signed-out visitors: `pages/Landing.jsx`, parts in `components/landing/`, styles `landing.css` (shell) and
  `landingDemos.css`. Sections: day plan + quick send + inbox, Business sidebar, pipeline, automations, Studio, Life, questions.
- The demos run the app's real rules through `lib/landingDemo.js` (capture syntax, free slots, starter workflows) on made-up people.
  Nothing is saved or sent. Workflows that text or email say they are paused while `BUSINESS_OUTBOUND_ENABLED` is off; keep that.
- **3D is only for the load animation** (`Intro.jsx`, owner's rule): a short video whose last frame matches the logo, which then
  shrinks into the header. Once per browser session, skippable, and skipped for reduced motion, data saver and `#section` links.
- Logo: `src/assets/brand/`. `tools/brand/bull.mjs` holds its shape for both the SVGs (`build-mark.mjs`) and the video
  (`build-intro.mjs`, needs Blender, EffectCraft and ffmpeg). Change the shape there, then rebuild both or the handover will jump.
- Tests: `tests/landing.test.mjs`.

## Short top bar + pinned links (2026-12-27)
- The top bar is one 40px line (46px on phones/touch): name, date and time, pinned links, search, account. Keep it one line.
- **Pinned links** (`PinnedLinks.jsx`, `PinnedLinksEditor.jsx`, rules in `lib/pinnedLinks.js`): the owner's own websites plus
  line separators in any position, saved in `ui_preferences.topbar` `{ items: [{id,label,url} | {id,line:true}], names }`. No migration.
  Icons come from the address (`SITES`); unknown sites show a letter, so no favicon is ever fetched. Nothing is pinned by default.
  Links that don't fit, and all links on a phone, are in the bookmarks menu. Tests: `tests/pinnedLinks.test.mjs`.

## Interface design rules (2026-12-27)
- Read `DESIGN.md` before changing any screen, and `PRODUCT.md` for who it is for. They are written in the format the
  Impeccable design skill (github.com/pbakaus/impeccable) reads, and hold what its audit of this app settled.
- The three that are easiest to break: coloured text uses `--accent-text` / `--red-text` / …, never the raw hue; solid
  accent fills use `--accent-fill` with `--on-accent`; nothing in the app is under 11px. `themes.test.mjs` checks contrast.

## Quick-capture widgets (2026-12-27)
- Windows, iPhone, Mac and a plain page (`/widget`) add ideas to the owner's main board (`primaryBoard`), first list by
  default. One dispatcher, `backend/widget.js` (`/api/widget/tasks|move`), serves Express and the Worker.
- Auth is a per-device `ctpw_` key, hashed in `api_keys` beside nutrition's `ctp_` keys; each API refuses the other's prefix
  (`lib/widgetKeys.js` tells them apart). Keys are made in Settings → Widgets (`WidgetSettings.jsx`). No migration.
- Clients live in `public/widgets/` and are served as they are: `windows.cs` (WPF, C# 5, compiled by `install-windows.ps1`),
  `iphone.js` (Scriptable), `mac.swift` + `install-mac.sh` (desktop panel around `/widget`), `widget.js` (that page).
  Each keeps the typed text and its task UUID until the save is confirmed, so a retry never adds it twice.
- Glass look on each: Windows photographs the desktop behind it, then blurs, bends and tints it (`Look`/`Paint` in
  `windows.cs`; solid when transparency effects are off); Mac puts native glass behind the page; `/widget` uses
  backdrop blur; Scriptable can't blur the wallpaper, so iPhone paints a gradient.
- `sw.js` must skip `/widget`: caching it would replace the app shell. Tests: `widget.test.mjs`, `widgetClients.test.mjs`;
  try one by hand with `node tests/helpers/widgetFixture.mjs 3199`. Setup: `docs/widgets.md`.

## Businesses area (2026-12-27)
- **Businesses are their own section again**, apart from projects and channels (replaces the merged "Business" section
  below): `/businesses` (`pages/Businesses.jsx`, sidebar folder `folder:businesses`) and `/businesses/:id/:tab?`. A
  business is still a `projects` row with `kind = 'business'` plus one `businesses` row; `ProjectDetail.jsx` renders both
  areas and redirects to the right one. Build links with `workspacePath(project, tab)` from `lib/projectRoutes.js`, never
  by hand. Old `/projects/:id/...`, `/agency`, `/business` and `/projects?kind=business` links redirect.
- **Tabs per business** (`lib/businessTabs.js`): CRM, Task board, Reviews, Automations, Notes, Canvas and web links, in
  any order and with any name. Stored in `businesses.settings.tabs`; a business without it shows every tab. Dashboard and
  Business setup are always there. Removing a tab only hides it: data stays, its link still opens, automations keep
  running. Edit with `BusinessTabsEditor`; defaults for new businesses are in `ui_preferences.businesses.tabs`.
- **New business** needs only a name and tabs. `createBusiness` sets up only what the tabs need (starter automations,
  own board), and setup tasks are opt-in.
- **Icons**: `iconOf(project)` in `lib/projectKinds.js` gives the chosen icon or the default for its kind (project folder,
  business shop, channel YouTube). Choices live in `ui_preferences.projectIcons` `{ [projectId]: 'ti-…' | null }`;
  `WorkspaceProvider` puts the result on each project row. Draw it with `ProjectIcon`, choose it with `ProjectIconPicker`.
- **Deleting** (projects, businesses and channels): `components/projects/ProjectDelete` (row trash button, tick several,
  Delete key, ⋯ menu, details dialog, Business setup) confirms and calls `deleteProjects`. Notes and tasks stay unless "Also delete its task board" is ticked; only a business's own board
  (`ownBoard`) is ever offered, never a shared one.
- **Task board tab**: a business has its own board (`boards.project_id`) or, if older, its column on the shared Clients
  board until "Move them to its own board" is pressed. `ownBoard` / `tasksOfProject` in `lib/links.js` handle both.
- To add a tab type: add it to `TAB_TYPES`, render it in `BusinessTab.jsx` or `ProjectDetail.jsx`, and give related
  dashboard widgets a `tabs` filter in `lib/projectDashboard.js`. Tests: `tests/businessTabs.test.mjs`.

## Business workspaces / agency mode (2026-12-21)
- **One Business section** (superseded 2026-12-27, see above; `/projects` now holds projects and channels): `/projects` (sidebar folder "Business", id still `folder:projects`) lists projects, businesses
  and channels, filtered by `?kind=project|business|channel`. `projects.kind` + `projects.channel` jsonb (same migration);
  `lib/projectKinds.js` (`kindOf` also treats a project with a businesses row as a business). The Businesses filter is the
  old Agency view (numbers, needs, per-business table); `/agency` and `/business` redirect. "New" offers New project /
  business / channel (also `?new=<kind>`, the palette and the sidebar + menu); `ProjectCreate` takes `kind`.
- **Channels** = Shorts channels made with Content Factory (desktop-only folders + `publisher.mjs` CLI, no API). The Channel
  tab (`ChannelTab.jsx`) holds slug/engine/platforms/cadence, links Socials accounts, and copies a setup prompt for Claude
  in the Content Factory folder; setup tasks land on a **Channels** board column. A desktop bridge for status is future work.
- **Project page sections** (`lib/projectSections.js`): one flat list, no nested nav. Dashboard, then for a business
  Pipeline / Contacts / Reviews / Automations, then Channel / CRM when they apply, Excalidraw, Context, and Business setup
  last. URLs are `/projects/:id/<section>`; old `/business?view=x` links redirect. The list runs **vertically beside the
  content when the main nav is the top bubble bar** and **horizontally under the header when the main nav is the sidebar**
  (phones: horizontal). Businesses hide the open-tasks glance bar. The header is one slim line (breadcrumb with the
  name, stepper, status, pin); there is no big title or description line.
- **CRM sheets live in projects** (2026-12-21): no CRM folder in the main nav. Every project has a Contacts section: for a
  business, its contacts with the linked CRM sheet underneath; for other kinds, the linked sheet (`ProjectCrm`).
  `/projects/:id/crm` and `/crm/:id` of a linked sheet redirect to that Contacts section; `/crm` (palette "CRM sheets")
  remains for sheets not linked yet, which the Business page also lists. `BusinessScope` loads business data once per page.
- **Project dashboard v2** (`lib/projectDashboard.js`, `components/ProjectDashboard.jsx`): Customize like the main
  dashboard: 1–4 columns with widths, add/remove/drag/resize widgets, any main-dashboard panel (`main:<id>`, via
  `ProjectMainWidget.jsx`), plus project, business and channel widgets filtered by kind. Saved per project in
  `ui_preferences['projectDashboard-<id>']`; "Use for every <kind>" saves `projectDashboard-default-<kind>`, which
  projects without their own layout use. v1 layouts (`columns` of ids, `sideWidth`, `heights`) migrate on read.
- A business's tools live in `components/business/`. Data: `businesses` + `business_*` tables (owner RLS,
  same-owner triggers; `business_google_tokens` service-role only), migration `20261221-business-workspaces.sql`.
- Pure rules shared by browser and backend: `lib/business.js`. Browser data layer: `lib/businessStore.js`.
  Engine + public routes + Google Business Profile: `backend/business.js` (`/api/business/*` Bearer,
  `/api/public/forms|reviews/*` no auth). Worker cron now ticks every 5 minutes; older jobs keep 15-minute cadence.
- Task connection: business tasks land in the project's linked column (a **Clients** board column is created
  and linked when missing). Customers never sign in; no team seats or sharing (owner-only rule still holds).
- Setup and behaviour: `docs/business-workspaces.md`. Tests: `tests/business.test.mjs`.

## Calendar and project task lists (2026-12-18)
- Calendar is the single navigation item. Day (phone default), Week (desktop default) and Month share the task tray. Full view uses `/calendar?view=tasks`. The Kanban editor lives at `/calendar/board/:boardId?`, with redirects preserving old `/todo` board, column and task links.
- `TaskTray.jsx` uses a local Customize draft. Done saves `ui_preferences.calendar.taskLayout` through the existing merge RPC. Each widget stores its project ID and optional dimensions. Other tasks collects open work outside the selected lists. See `lib/calendarTasks.js` and `tests/calendarTasks.test.mjs`.
- Link a project explicitly from Add list or Project settings. Changing a layout never moves tasks. Task capture uses the linked board and column, and scheduling still uses `calendar.blocks`.

## Custom combined Inbox (2026-12-09)
- `/inbox` is a custom, read-only combined feed. Direct adapters: multiple Gmail/Outlook accounts,
  Instagram professional DMs, Facebook Page Messenger and existing Twilio SMS-capable numbers.
  No external inbox middleware. Replies/attachments open in the provider app; no message sending,
  purchasing, webhook changes or provider read-state changes are implemented.
- `backend/inbox.js` is the Bearer-only Express/Worker dispatcher; OAuth callbacks require signed,
  browser-bound state. Mail adapters: `inboxProviders.js`; Meta/Twilio: `inboxMessaging.js`.
  Credentials live in service-role-only `inbox_accounts` (RLS, no browser policy); migration
  `20261209-combined-inbox.sql` is also in the schema. Never return tokens to the frontend.
- Instagram's DM grant is separate from Socials analytics. It renews on reads and daily at
  04:00 UTC through the existing Worker cron (`renewInboxConnections`). Gmail/Outlook refresh on read.
  Personal Facebook chats and existing phone SMS need separate device/provider integrations.
- Latest 20 items/account, loaded on entry or Refresh. Per-account failures preserve other feeds;
  unknown unread status stays null. Setup: `docs/combined-inbox.md`; tests: `tests/inbox.test.mjs`.
- User onboarding is provider sign-in buttons only (`InboxConnections.jsx`), with no developer settings or keys.
  Twilio provisioning lives separately under Settings → Inbox (`InboxPhoneSettings.jsx` and `InboxPhoneForm.jsx`).
  Never offer the server's `TWILIO_*` numbers there (registration is open). Reading needs no A2P; sending does.
  Gmail prefers the optional `INBOX_GOOGLE_CLIENT_*` pair (`providerClient`). Operator preflight: `node tools/inbox-setup-check.mjs`. HTTPS callbacks default
  from `FRONTEND_URL`; apps/permissions still need one-time registration with each provider.
  `reconnect_required` errors show Reconnect; temporary errors show Retry. Reconnect signs and
  verifies the existing account identity, preserving credentials when a different account is selected.

## Employee profiles + sidebar create menu (2026-12-09)
- The + beside the sidebar name and clock opens New employee (first), New project, New task and New note.
  `SidebarCreate.jsx` uses existing project/task/note writers; creation dialogs load on demand.
- Employee links follow the main sidebar groups after a separator, above the pinned-page dock.
  `/employees/:id` opens a saved profile with name, role, provider, color and instructions.
- Profiles live in `ui_preferences.employees`, keyed by UUID, through the existing atomic preference RPC.
  Null entries represent removed profiles (Undo restores one key). `lib/employees.js` validates reads/writes.
- This is profile setup only: no subscription login, desktop runner, task execution or fabricated connection state.
  Credentials must never be saved in these preferences. The retired agent tables remain retired.

## Projects overview redesign (2026-12-07)
- `/projects` (`pages/Projects.jsx`, styles `projectsOverview.css`) has List / Board / Cards views, a status strip
  (All open · Active · Paused · Complete with counts), KPI row, search, sort (needs attention, recent activity,
  newest, name, most open tasks) and pins. View/sort/pins live in `ui_preferences.projects` (no schema change).
  Dragging a project (native DnD, `lib/useProjectDrag.js`) onto a board column or a status pill changes its status,
  with an Undo toast. Shortcuts: `/` search, `N` new project, `1/2/3` views; on a project page `[` / `]` step projects.
- Signals (open / overdue / due in 7 days / next task / notes / last activity) come only from the linked To Do
  column and `knowledge_notes.project_id`: pure logic in `lib/projectsOverview.js` (tests `projectsOverview.test.mjs`),
  light rows loaded by `lib/useProjectSignals.js`. Components in `components/projects/`.
- Project page header: breadcrumb + stepper, colour, status switch, pin, description/goal and a "glance" strip.
  New `activity` project widget (in the default side column). Settings/new-project dialogs edit description, goal, colour.
- Local preview without sign-in: launch config `projects-fixture` (`.android-tools/`, gitignored, fake in-memory Supabase).

## Dashboard: minimal widgets (2026-12-21)
- Widgets show no headings: what each is for comes from its content (`styles/dashboardMinimal.css`).
  `.dash2-panel-title` stays in the DOM for screen readers; a link title becomes a small ↗ in the
  top-right corner beside the fold chevron, both shown on hover (always, faintly, on touch). With a
  mouse, a widget's head controls (ranges, date nav, counts) float in that corner on hover instead of
  taking a row. New panels: keep using `PanelTitle` / `.dash2-panel-head`, don't add visible labels.

## Dashboard: seamless view + saved layouts (2026-11-21)
- Outside Customize the row is `.dash2.is-seamless`: the columns fuse into ONE surface (no per-column card,
  no gutters, no rules between panels); Customize (`.is-editing`) brings the per-column surfaces, dividers
  and tools back. Column widths only drag in Customize now. Styles: end of `styles/dashboardOptions.css`.
- **Saved layouts** ("configurations"): `dashboard_widgets.configs [{id,name,widths,columns}]` + `active`
  (pure helpers in `lib/dashboardLayout.js`, ≤8, names ≤24 chars, tests in `dashboardLayout.test.mjs`).
  They show as a segmented switcher left of "Capture context" (view mode only). Customize → Saved layouts
  (`components/DashboardLayouts.jsx`) saves the current layout as a new one, renames, reorders, deletes
  (toast Undo). Customize edits are a draft: **Done** writes them to the active layout, "Save" there forks a
  new one and leaves the active one untouched. Outside Customize every persist mirrors the live layout into
  the active config (panel settings stick). With an active config, `normalize()` skips the default-layout
  migrations. Local preview without sign-in: launch config `dashboard-fixture` (`.android-tools/`, gitignored).

## Meal estimates on the owner's desktop model (2026-11-21)
- `/api/nutrition/analyze` tries the owner's **Windows desktop model first** and falls back to Claude. `backend/localAi.js`
  (`estimateOnDesktop`) enqueues the validated meal, waits up to `LOCAL_WAIT_MS` (42 s, ~1.5 s polls to stay inside a Worker's
  subrequest budget) and returns `{ estimate, usage:{estimated_cost_usd:0}, engine:{kind:'desktop',model} }`. Off / not ready / busy /
  failed / junk / timeout → `{ skipped }` → Claude, as before (`engine.kind:'claude'`). Desktop estimates never touch the AI spend limits.
- The meal contract is shared: `backend/mealPrompt.js` (`validateMealInput`, `mealInstructions('claude'|'local')`, `mealEstimateSchema`,
  `finishMealEstimate`, `looseMicros`). `claude.js` uses it unchanged (Claude's prompt is byte-identical); local results drop invalid micros.
- Relay = Room Control's pattern: `local_ai_bridges` + `local_ai_jobs` + `local_ai_relay` RPC, service-role only, RLS on, no browser
  policies (`migrations/20261121-local-ai.sql`, also in the schema). Routes live in the nutrition dispatcher, so no route-table edits:
  session `GET local/status`, `POST local/pair|revoke`; desktop `ctla_` key `POST local/bridge/poll|complete`. The photo is cleared
  from the row at claim, expired rows are scrubbed, and a result is deleted once read. One running job per desktop; ≤2 queued.
- Desktop: `tools/local-ai-bridge.mjs` (Node, outbound only, Ollama on loopback, DPAPI key via PowerShell, single instance via named
  pipe, log `.local-ai/bridge.log`), pure parts in `tools/local-ai-core.mjs`, installer `tools/local-ai-install.ps1` (hidden logon task
  "CTRLpanel Local AI Bridge" via `conhost --headless`). Default model `qwen2.5vl:7b`. `.local-ai/` is gitignored.
- Local tuning, measured on the owner's RTX 5060 (8 GB): `num_ctx` 4096 (8192 spills to CPU), `num_predict` 1200 + one retry (≈1/12
  answers run away), and `localMealSchema()` makes the model list `items` before totals, which `parseOllamaReply` sums in code (fixes
  heavy undercounting). Desktop estimates are still rougher than Claude and rarely include micros. Don't raise these limits casually.
- UI: `LocalAiSetup.jsx` in Settings → Nutrition; the meal editor says where an estimate ran. Tests: `tests/localAi.test.mjs`.

## Weekly Review + Agents folder removed (2026-11-19)
- `/review` and the whole Agents folder (`/agents`, Opportunities + Industry Problems agents) are gone:
  pages, sidebar/palette entries, the Opportunities and Industry Problems dashboard panels, the
  "Weekly review" AI one-tap, `/api/agents/*` (Express + Worker), `reserveAgentRun`, the resume parser
  and the agent prompts in `backend/claude.js`. Old URLs fall through to the Dashboard; saved layouts
  silently drop the retired panel ids.
- The dashboard's week-at-a-glance numbers still use the rolling 7-day helpers, now in
  `src/lib/weekStats.js` (`weekWindows`, `habitStats`, `taskStats`, …; tests `weekStats.test.mjs`).
- The agents' tables (`agent_configs`, `opportunity_runs`, `opportunities`, `industry_runs`,
  `industry_problems`) were dropped (`migrations/20261119-drop-agents-tables.sql`, also in the schema's
  retired-features block). Never reuse those names.

## iCloud Calendar read + write, resizable Day Plan (2026-11-16)
- **The Calendar is writable through iCloud (CalDAV).** `backend/caldav.js` is one Bearer-only dispatcher
  (`handleCaldavRequest`) for Express (`backend/routes/caldav.js`, thin adapter) and the Worker:
  `GET /api/caldav/status` · `POST /api/caldav/connect|disconnect|calendars|list|create|update|delete`.
  Connect takes an Apple ID + **app-specific password**, verifies it against iCloud, then stores it
  AES-256-GCM-sealed (key = `CALDAV_SECRET`, else the service-role key) in `caldav_accounts`
  (service-role only, RLS on with no policy; `migrations/20261116-icloud-caldav.sql`, also in the schema).
  The password never returns to the browser.
- Safety: only `https://*.icloud.com` is contacted (redirects re-checked every hop), and every href the
  browser sends must sit inside the account's own calendar home (`ownUrl`). Apple's 401 is returned as
  **422 `code: auth`** so it can't read as an expired CTRLpanel session.
- Reads reuse `backend/ical.js` (`icsToEvents`, which now also returns `uid` and `notes`). iCloud events
  carry `source:'icloud'`, `href`, `etag`, `recurring`, `editable`. Writes: create = PUT + `If-None-Match: *`;
  update = GET, `patchIcs` rewrites only the edited props (keeps VALARMs, attendees, X- props; bumps
  SEQUENCE), PUT + `If-Match` (412 → 409 `conflict`); moving calendars = PUT copy then DELETE; delete =
  DELETE + `If-Match`. **Repeating events are read-only** (they'd need RECURRENCE-ID overrides).
- Frontend: `icloud` in `lib/api.js`; pure helpers in `lib/calendarEdit.js` (`mergeCalendarSources` drops a
  public-feed copy of an iCloud event by uid+start, `newDraft`/`draftFromEvent`/`eventFromDraft`,
  `canEditEvent`). `CalendarICloud.jsx` (connect dialog), `CalendarEventEditor.jsx` (create/edit/move/delete;
  remembers the last calendar in `ui_preferences.calendar.icloudCalendar`). Calendar page: footer "iCloud"
  button, "New event", agenda "Add", and clicking an empty grid slot (`CalendarWeekGrid` `onCreateAt`)
  creates at that half hour. `useCalendarEvents` merges iCloud too; `refreshCalendarEvents()` reloads every
  mounted copy after a write.
- **Day Plan timeline resizes**: drag its bottom edge (or arrow keys on the handle), double-click / the
  ↕ button toggles the full 6 AM–midnight day. Height is saved per panel in `cfg.timelineH`; the grid
  auto-fits hours (30–64 px). Editable iCloud events open the editor in place; empty slots create events.
- Tests: `tests/caldav.test.mjs` (fake iCloud behind global fetch + fake DB), `tests/calendarEdit.test.mjs`.

## Room Control (2026-11-15)
- `/room` is the lazy Room Control page, with sidebar/palette entry and optional
  `room_control` dashboard panel. Use the existing theme tokens and shared controls.
- `backend/room.js` is the Bearer-only shared Express/Worker dispatcher. Only a
  server-provisioned controller's verified owner can command/pair/revoke. Desktop
  `ctrb_` keys can only poll/ack; they never authorize user commands or other data.
- `room_controllers`, `room_commands`, and `room_relay` are service-role-only with
  RLS and no browser policies; migration `20261115-room-control.sql` is also in the
  schema. No automatic history deletion. Commands expire, are claimed once, and
  have per-light receipts. Never replay uncertain physical commands.
- Windows bridge: `tools/room-bridge.py`, local MAC/profile allowlist, outbound-only
  HTTPS, DPAPI credential, hidden logon task installed by `tools/room-install.ps1`.
  `.room-local/` is private and gitignored. Never print keys or seed unknown lights.
- Tests: `roomControl.test.mjs`, `room_protocol_test.py`; operation and protocol
  references: `docs/room-control.md`. Last-sent settings are not live readings.
- Fourth light (2026-11-21): `headboard`, ELK-BLEDDM F9, profile `elk-bleddm`
  (elkbledom bytes, write without response + 0.3 s settle via
  `NO_RESPONSE_PROFILES` / `SETTLE_SECONDS` in `room_protocol.py`). It advertises
  rarely, so commands can miss until it advertises again (power-cycle helps).
- Fifth light (2026-12-05): `sunset`, "Sunset lamp" (Amazon sunset projector),
  LEDnetWF02002791D541, product 0x27, profile `lednetwf-v5`, `cct: false` (RGB only).

## AI access + spend limits (2026-10-12)
- **Every `/api/ai/*` route needs a signed-in user** (Bearer token only — never `?token=`). One dispatcher, `backend/ai.js`
  (`handleAiRequest`), serves Express (`backend/routes/ai.js`, a thin adapter) and the Worker; add AI routes there, not in two places.
  It also validates input (1 MB body, ≤200 chat messages / supplements, names ≤200 chars) before anything is reserved.
- **`backend/aiGuard.js` decides who may spend the server's `ANTHROPIC_API_KEY`.** `reserveAi({user, apiKey, estimateUsd})` returns a lease:
  it *reserves* an estimate, then `settle({usd,input_tokens,output_tokens})` swaps in the real cost (no `usd` keeps the estimate; `release()`
  refunds a call that spent nothing). Helper: `withAiLease` (one-shot calls — a throw refunds). **Any new code that can reach the server key must go through
  these** — today that is the dispatcher and nutrition `/analyze`. A call with the user's own key from Settings → Connectors (`apiKey`) is
  authenticated but free and uncounted.
- Limits are per user per **UTC** day: `AI_DAILY_USD_LIMIT` (default 10; `0` switches the shared key off), `AI_DAILY_REQUEST_LIMIT` (500),
  `AI_BURST_PER_MINUTE` (30, in memory per runtime instance), and optional `AI_ALLOWED_EMAILS` (only those accounts may use the shared
  key; registration is open, so set it). Refusals are 429 `{error, code: requests|spend|rate}` (+`Retry-After` for `rate`), 403 `forbidden`, or
  503 `limiter` — the limiter fails closed if the database errors. `GET /api/ai/usage` feeds Settings → "AI usage today" (`AiUsage.jsx`).
- Storage: `ai_usage` + RPCs `ai_usage_reserve` / `ai_usage_settle` (`migrations/20261012-ai-usage.sql`, also in the schema). Server-only, like
  `google_tokens`: RLS on with no policy, and the SECURITY DEFINER functions are executable by `service_role` only. If the migration isn't applied
  yet the caps fall back to in-memory counters and usage reports `persistent: false`.
- The public `/api/health` no longer reports whether an Anthropic key is configured. Tests: `tests/aiGuard.test.mjs`.

## Reliable writes, visible load errors, deploy gate (2026-10-12)
- **`useCrud` no longer lies about saves.** Its optimistic `add/patch/remove` run through `src/lib/crudWriter.js` (pure, injectable, tested in
  `tests/crudWriter.test.mjs`): a rejected insert removes the placeholder row and `add` resolves to `null`; a rejected edit rolls back only the
  keys still holding the failed value; a rejected delete puts the row back where it was; an update that matches no row (deleted elsewhere / RLS)
  counts as failed and reloads. Editing or deleting a row whose insert is still in flight waits for the real id — a `tmp-…` id is never sent to
  the database. **Callers must treat a falsy `add()` result as failure** (the three that use it already do).
- Failures reach the UI through one window event (`src/lib/writeStatus.js` → `ToastProvider`): an error toast with **Retry**, de-duplicated by
  `key` (`table:action`). `useRows` now exposes `error`, toasts a failed load with Retry, and keeps already-loaded rows when a refresh fails
  instead of blanking to the empty mock. This is the seam for a future save-status indicator (#18 in the 2026-10-12 audit).
- **Deploy gate**: `npm test` runs the suite (`node --test tests/*.test.mjs`, Node ≥22). `npm run deploy` = `scripts/deploy.mjs`: the git tree must be
  clean (modified/staged/untracked all block) → `npm run build` → `npm test` → writes `dist/version.json` (commit, subject, dirty flag) → `wrangler deploy`.
  `npm run deploy:check` runs everything but the final deploy. `ALLOW_DIRTY_DEPLOY=1` is the emergency override (stamps `dirty: true`). Check what is
  live with `GET /version.json`. Local scratch (`.finance-release/` — holds a copy of `.env` — `finance-launch-tests.log`, `.claude/`) is gitignored.

## Combined Health page + nutrient targets (2026-10-11)
- **One Health page**: `/health` (`pages/health/Health.jsx`, styles `health.css`) stacks Nutrition → Supplements → Fitness → Weight, each
  a component in `components/health/`. `/health/nutrition|supplements|fitness` render the same page and scroll to
  that section; links should use `/health#nutrition|#supplements|#fitness|#weight` (`?log=photo|text` opens the meal editor). In the
  sidebar, Health is a plain top-level link (like Dashboard) — no folder and no sub-pages. Each section is flat — no collapsible
  sub-sections (the trends chart and the supplement AI tools are always visible). There is no per-day Meals list: Nutrition's
  **Past entries** button opens a dialog of every logged meal grouped by day (newest first, 14 days at a time) with edit/delete.
  The weight log is its own last section (`Weight.jsx`, with its own date field). `lib/useMealTimeZone.js` returns the saved meal
  timezone. The Fitness section has no header, "Today" button or "weekly rhythm" label — just the week summary, day tabs and routine.
- **Nutrition goes past macros.** `lib/nutrition.js` defines `NUTRIENTS` (calories/protein/carbs/fat) and `MICRO_NUTRIENTS`
  (32 keys with units; starting targets are FDA Daily Values; sodium, saturated fat, added sugar and cholesterol are `limit: true`).
  Meal micros live in `nutrition_logs.micros` jsonb; **a missing key means unreported, never zero** (`micronutrientTotals` returns
  `amount: null`, and `reported`/`meals` for partial coverage). Targets live in `user_goals` (macros in their columns, micros in
  `user_goals.micros`); a target of 0 turns that nutrient's bar off. Apply `migrations/20261011-health-nutrients.sql` (also in the
  schema) — it adds both columns and the `set_nutrition_target(nutrient, target)` RPC, which patches one target atomically
  (RLS-scoped, `security invoker`). **Never write goals with a whole-row update** — it would clobber the other targets.
- **Shared display + editing**: `NutrientProgress` (box with a progress bar across the top; click to edit), `NutrientTargetEditor`
  (modal → `saveNutritionTarget`), `NutritionOverview` (macro boxes + micronutrient grid, `detailed`/`compact` props). The Health
  page and both dashboard panels use `NutritionOverview`, so bars and targets stay identical. Panels: `nutrition` = "Nutrition ·
  Complete" (macros + micros + recent meals) and `nutrition_macros` = "Nutrition · Macros" (`NutritionMacrosPanel`, macros only).
  Existing saved layouts keep the `nutrition` id. Meal estimates (photo/text, `analyzeNutritionMeal`) and the GPT `/api/nutrition/log`
  contract (optional `micros` object, API contract version 3.0.0) carry micros. **Micros are never typed in**: the only sources are the photo/text analysis (shown read-only in the meal editor; changing the input re-analyzes) and the GPT's estimate. There are no manual micronutrient fields, and the Master Controller is blocked from writing `nutrition_logs.micros`. Only *targets* are user-edited.
- Tests: `tests/nutrients.test.mjs` (micro validation/totals/goals/progress/OpenAPI), `tests/nutrition.test.mjs` (API round trip).

## Fitness plan + Excalidraw update (2026-10-11)
- **Fitness is a weekly plan, not a workout logger.** The Fitness section of `/health` (`components/health/Fitness.jsx`, styles `fitness.css`,
  pure logic `lib/fitnessPlan.js`, tests `fitnessPlan.test.mjs`) shows Mon–Sun with today preselected; each day has a free-text
  split name (Push/Pull/Legs/Rest/anything) and an ordered exercise list `[{id,name,sets,reps,weight,note}]` stored in
  `fitness_schedule.exercises` (jsonb; apply `migrations/20261011-fitness-plan.sql`, also in the schema). Sets/reps are text
  ("8-10", "AMRAP"). The page has no fixed starter week: day names, routines and notes come only from saved user rows.
  The responsive routine view separates sets/reps/weight, and `lib/useFitnessPlan.js` validates DB saves and exposes load failures. The `fitness` dashboard panel
  (Today's Training) renders today's routine + tomorrow's split. The `workouts` panel and workout logging UI are retired;
  `workout_logs` is kept for history.
- **Excalidraw**: serialized scenes never contain scroll/zoom, so `ExcalidrawBoard` opens with `scrollToContent` (otherwise
  drawings away from the origin looked empty). Stored scenes in `projects.excalidraw` are never rewritten on open — only on a real
  element change. The tab has a Full screen toggle (Fullscreen API + fixed-overlay fallback; Excalidraw needs a window `resize`
  nudge when its container changes size).

## Social connectivity update (2026-10-11)
- Socials supports YouTube, Instagram and X accounts, plus a combined content-performance view.
- All social API routes now share `backend/socials.js` through `backend/routes/socials.js` and Worker; connect is a bearer-authenticated POST returning a provider URL and setting a browser-bound HttpOnly cookie. Never put a Supabase session token in social OAuth URLs.
- X uses `backend/x.js`, OAuth 2.0 S256 PKCE, read-only scopes + offline access, and the service-role-only `x_accounts` table. Apply `migrations/20261011-social-connections.sql` (also appended to the schema).
- X metrics are lifetime totals for posts published in the selected range. Load only on request because X API reads use credits; do not auto-poll X content. YouTube now returns top-video performance, and Instagram supports a 28-day overview range.
- YouTube also returns `latestPosts` (12 newest uploads from the channel's uploads playlist, newest first) with lifetime public counts and watch metrics, independent of the channel date range. `latestStatus` and `latestNotes` distinguish empty content from failed reads; missing/pending metrics remain null. `YouTubePublications` renders the channel list and a six-video overview preview. Channel Analytics failures preserve available publications and return null totals, never fabricated zero performance.
- Setup checks expose only missing credential names, callback URLs and storage status. Credentials remain server environment/Worker secrets. See `docs/social-connections.md` and `tools/social-setup-check.mjs`. Tests: `socialConnections.test.mjs`, `instagram.test.mjs`, `socialPlatforms.test.mjs`.

> Read this file at the start of EVERY session before writing code.
> **`supabase-schema.sql` is the single source of truth for the database.**
> This doc describes architecture and conventions; when in doubt about a
> column or table, read the schema file — do not trust memory or old docs.

## Identity
- App name: CTRLpanel · Tagline: by ONYX · Owner: Cameron McCann
- Purpose: private, personal Life OS for the owner. Authentication and RLS stay
  in place for data safety, but there are no cross-user collaboration features.
- Local dev: frontend http://localhost:5173 (Vite) + API http://localhost:3001 (Express)
- Production: Cloudflare Worker (API) + static assets, single deploy — see Deployment.

## Tech Stack
| Layer | Technology |
|-------|-----------|
| Frontend | React 18 + Vite, plain CSS custom properties (NO Tailwind, NO component libs) |
| Auth + DB | Supabase (email auth; Postgres with Row-Level Security on every table) |
| Backend (local dev) | Node + Express (`backend/server.js`, port 3001; Vite proxies `/api`) |
| Backend (production) | Cloudflare Worker (`worker/index.js`) serving the same `/api` surface + `./dist` assets |
| AI | Anthropic Claude API — model `claude-sonnet-4-6` (valid, current alias for Claude Sonnet 4.6 — do not "fix" it) |
| Google Calendar | Two-way sync via plain REST OAuth (`backend/google.js`, no googleapis dependency — must stay Workers-compatible) |
| Icons / Charts / DnD / Canvas | Tabler webfont · Recharts · @dnd-kit · @excalidraw/excalidraw (lazy-loaded) |

## Architecture — the rules that keep this private
1. **Auth gates everything.** `AuthProvider` (src/components) holds session/profile/
   settings; routes are wrapped in `RequireAuth`; signed-out users see the public landing page at `/`,
   `/login` and `/register`. Signed-in visits to `/` still open the Dashboard. New accounts are provisioned empty by a DB trigger
   (`handle_new_user` → profiles + user_settings). **Never seed user data.**
2. **RLS does the isolation.** Every data table has `user_id default auth.uid()`
   and an "own rows" policy. The browser uses only the anon key; inserts never
   pass `user_id` explicitly.
3. **Two keys, two worlds.**
   - Frontend: `VITE_SUPABASE_URL` + `VITE_SUPABASE_ANON_KEY` (safe, RLS-scoped).
   - Backend only: `SUPABASE_SERVICE_ROLE_KEY` — bypasses RLS. Used exclusively
     for `google_tokens` (which has RLS enabled with NO policy, so the browser
     can never read OAuth tokens) and the other service-role-only tables.
4. **All DB access goes through `src/lib`**: `supabase.js` (client + auth +
   CRUD + `queryTable`), `useData.js` (`useRows`, `useCrud` with optimistic
   updates). Components never import @supabase/supabase-js directly.
5. **All Claude calls go through the backend** (`backend/claude.js`). Per-user
   Anthropic keys from Settings → Connectors take precedence over the env key.
6. **Backend modules must run in BOTH runtimes** (Express dev + Cloudflare
   Worker prod). That means: plain `fetch` for HTTP, `node:crypto` only
   (nodejs_compat covers it), read `process.env` at call time, no Node-only
   packages (this is why googleapis was removed).

## Database (summary — schema file is authoritative)
- Identity: `profiles`, `user_settings` (accent, font, connectors jsonb,
  dashboard_widgets jsonb, `ui_preferences` jsonb, birthdate/life_expectancy
  for Life View)
- Tasks: `boards` (per-user, `columns` jsonb = custom Kanban columns), `tasks`
- Projects: `projects` (+ `charter` jsonb, `notes_list` jsonb, `files` jsonb
  [{title,url,type,added_at}], `service_links` jsonb [{id,label,url,icon,paid}]
  = per-project Services quick-links bar, `excalidraw` scene jsonb,
  `excalidraw_preview`, `crm_board_id` → linked CRM page)
- CRM: `crm_boards` (multiple CRM pages, `columns` jsonb = custom columns,
  + `spreadsheet_id`/`spreadsheet_url`/`spreadsheet_title`/`sheet_name` when the
  page is backed by a Google Sheet), `crm_contacts` (+ `board_id`, `custom`
  jsonb for custom-column values — only used by non-sheet-backed pages),
  `google_sheets_tokens` (service-role only, RLS with no policy)
- Calendar: `calendar_events` (local fallback; Google is primary when connected),
  `google_tokens` (service-role only), `caldav_accounts` (iCloud CalDAV login, sealed
  password, service-role only)
- Socials: `youtube_channels` (service-role only; per-user OAuth tokens + cached
  channel stats, exposed to the owner only through `/api/youtube/*`)
- Health: `nutrition_logs` (+ `notes`, `micros` jsonb), `weight_logs`, `water_logs`,
  `user_goals` (+ `water`, `micros` jsonb of micronutrient targets), `supplements`, `supplement_logs`,
  `fitness_schedule` (weekly plan; `exercises` jsonb), `workout_logs` (retired, history only)
- Nutrition API: `api_keys` (hashed per-user keys for the external logging endpoint)
- Habits: `habits`, `habit_logs` (unique habit_id+log_date)
- Finance: `accounts`, `net_worth_snapshots`, `income_sources`,
  `expense_categories`, `transactions`, `holdings`, `portfolio_snapshots`, `dividends`
- Socials: `youtube_channels` (one row per connected channel: channel_id,
  title/thumbnail, `label` = the user's own name for the section (nullable,
  falls back to title), cached sub/video/view counts, google_email + OAuth tokens —
  service-role only, RLS enabled with NO policy, same pattern as google_tokens;
  unique on (user_id, channel_id) so a user can connect many channels)
- Socials (Instagram): `instagram_accounts` (one row per connected Instagram
  professional account: `ig_user_id`, `username`, `label`, `account_type`, cached
  follower/following/post counts, the 60-day `access_token` + `expires_at` — same
  service-role-only pattern as `youtube_channels`; unique on (user_id, ig_user_id)).
  Apply `migrations/20261006-socials-instagram.sql` before first use.
- Retired, data kept: `report_sources`, `reports` and the `reports` storage
  bucket from the removed Reports feature (no longer defined in the schema).
  The Agents folder's tables were dropped on 2026-11-19 (retired-features block)
- **Schema changes**: append idempotent SQL (`create table if not exists`,
  `add column if not exists`) to `supabase-schema.sql` and add the table to the
  RLS loop. The whole file must always be safe to re-run.

## Feature Map (what exists — do not rebuild)
- **Dashboard** — card-less, fully **dynamic** layout on a horizontally extensible canvas. Panels render
  directly onto one seamless surface per column (hairline dividers between
  them), NOT in individual widget cards — keep it that way.
  · `src/pages/Dashboard.jsx` is only the **layout engine**: drag panels within
    and across columns (@dnd-kit multi-container sortable + `DragOverlay`),
    per-panel height resize (drag the bottom edge), remove, and an Add-panel
    picker grouped by section. A **Customize** toggle reveals that chrome; the
    dashboard is clean and read-only until then. Column widths drag too.
  · **Canvas**: any number of columns (up to `MAX_COLS` = 12, "Add column" in Customize, or
    "+ New" in the Add-panel picker); each has a pixel width that is a MINIMUM (260–900, default
    280) — spare room is shared out in proportion, overflow scrolls. The canvas (`.dash2-canvas`)
    is the 2D scroller: **hold the middle mouse button (wheel click) and drag to pan**
    (`lib/useMiddleClickPan.js`; the press is cancelled so the browser's autoscroll never starts,
    a drag swallows "open link in new tab"), plus Shift+wheel/trackpad and header ← → arrows that
    appear when it overflows. Customize adds a bar per column (move ◀ ▶, remove — its panels move
    to the neighbouring column, never lost). Below 1100px the columns stack and the page scrolls
    (middle-drag then pans the page vertically). Pure rules live in `lib/dashboardLayout.js`.
  · `src/components/dashboardPanels.jsx` is the **panel registry**. Every panel
    is self-contained (fetches its own rows) and receives `{ cfg, onCfg }` for
    its per-instance settings. Add an entry to `PANELS` and it shows up in the
    picker automatically — that is the only step needed for a new widget.
    Groups: Work (board column, due soon, quick add, schedule, projects, CRM),
    Finance (net worth, cashflow, budget categories, portfolio),
    Health (nutrition complete, nutrition macros, weight, supplements, training), Habits
    (week grid, consistency trend, life), Socials (YouTube).
  · Layout saved to `user_settings.dashboard_widgets` as
    `{ v:7, widths:[px,…], columns:[[{uid,id,cfg,h}],…] }`. `normalize()` migrates
    v6 (percentage `cols`, converted to px minus divider space) and older v4/v5
    shapes, so never assume the stored shape — run it through that.
  The Master Controller is NOT on the page — it's a global bottom dock (see
  below). The legacy `dashboardWidgets.jsx` registry is superseded and unused.
- **Sidebar** (`src/components/Sidebar.jsx`): top-level links (Dashboard,
  Calendar, To Do, Habits, Health, Finance) + **folders**. A folder header is *only* a folder —
  clicking it expands/collapses, it never navigates. Sections with an overview
  page (CRM, Agents, Projects, Socials) expose it through the small `+` manage
  button on the header instead; that page is where new items get created.
  Open/closed state persists (localStorage + `ui_preferences.sidebar.folders`),
  as does the drag-resized width. Collapsed rail: hovering a folder icon opens a
  fixed-position flyout with the same sub-pages. Dynamic items come from
  `WorkspaceProvider` (projects, CRM boards, socials channels). Health and Finance are plain top-level links, not folders.
- **Master Controller dock**: `MasterControllerDock` in
  `src/components/MasterController.jsx`, rendered once in `App.jsx`. Fixed to
  the bottom on every page, hidden until the pointer comes within ~100px of the
  bottom edge, then springs up (bubble effect). There is no topbar MC button.
- **Calendar**: iCal-style time grid (Week/Day, 5 AM–midnight auto-fit, now-line,
  all-day row) + Month. Google two-way sync across ALL the user's calendars;
  calendar picker on events (colors follow calendar, hue-mapped to app palette);
  local Supabase fallback when not connected.
- **To Do**: multiple persisted boards; per-board custom columns (add/rename/
  reorder/delete); drag cards; cards auto-sort by priority within a column
  (Urgent→High→Medium→Low, stable within a tier). Boards and cards are
  owner-only; do not add sharing, membership, or invitation flows.
- **Projects**: list + per-project sub-pages (`/projects/:id`, dynamic sidebar
  items) with 6 tabs: Project Dashboard (per-project Services quick-links bar
  [add presets/custom, drag-reorder, "Paid" tags; `src/components/ServiceLinks.jsx`,
  saved to `projects.service_links`] + Charter + live roll-ups), Excalidraw
  (persisted scene + thumbnail), Board, Notes (pinnable, markdown), Files &
  Links, People (synced with linked CRM page).
- **CRM**: multiple pages (`/crm/:boardId`, in sidebar). A page runs in one of
  two modes:
  · **Supabase-backed** (default): `crm_contacts` rows, custom columns per page,
    inline editing, search/sort/hide columns, CSV import, bulk delete.
  · **Google Sheets-backed**: link a page to a spreadsheet and *that sheet
    becomes the source of truth* — CTRLpanel reads rows live and writes inline
    edits / new rows / deletes straight back, so full editing power stays in
    Sheets. Row 1 is the header (defines the columns); every tab in the
    document is selectable, so one page can surface several sheets. An
    **Open in Google Sheets** button sits top-right. UI in
    `src/components/CrmSheet.jsx` (+ `LinkSheetModal`: paste a Sheets URL, or
    create a new spreadsheet seeded with headers).
    Backend `backend/sheets.js` — same Google OAuth client with its own
    redirect URI (`/api/sheets/callback`); tokens in `google_sheets_tokens`,
    service-role only, never sent to the browser. Workers-compatible
    (plain fetch + `node:crypto`).
    **Scope rule — do not add a Drive scope.** Drive scopes are *restricted*,
    and Google then requires every redirect URI on the OAuth client to be
    HTTPS, which breaks `http://localhost` dev. Only
    `.../auth/spreadsheets` (sensitive, localhost-friendly) is requested, which
    is why sheets are linked by URL rather than browsed from Drive.
- **Habits**: tracker (14-day toggle grid, streaks) + Life View (birthdate,
  weeks-of-life; feeds the Life View widget).
- **Nutrition external API**: `POST /api/nutrition/log` authenticated by a
  per-user API key (Settings → Nutrition API; SHA-256 hash stored in
  `api_keys`). Entries land in `nutrition_logs` like manual ones.
- **Health / Finance**: full CRUD everywhere (inline edit + delete on every row);
  charts compute from real user data. **Investing** uses real market data from
  Yahoo Finance (`backend/finance.js`, plain fetch, no key; crypto maps to
  `<SYM>-USD`): live quotes polled every 10s (`/api/finance/prices`), a
  full-width portfolio performance chart with a 1W–ALL scale selector
  (`/api/finance/portfolio-history`, reconstructed from each holding's real
  history × shares), Holdings + Allocation side by side, and a per-holding
  detail modal with its own price chart (`/api/finance/history`).
- **Master Controller**: streaming chat (NDJSON over `/api/ai/chat`); frontend
  drives the agentic loop executing `query_records` / `create_record` /
  `update_record` / `delete_record` (+ `navigate_to`) via `src/lib/mcTools.js`
  against the RLS-scoped client; calendar tools route to Google when connected;
  delete requires in-app confirmation.
- **Settings**: profile, accent (8 swatches → CSS vars, per-user), font size,
  Connectors (Anthropic key, Alpha Vantage, custom) saved to `user_settings.connectors`;
  Nutrition API keys panel.
- **Socials** (`/socials`, `src/pages/socials/Socials.jsx`): **modular like
  Projects** — every connected channel is its own renameable section with its
  own sidebar entry and its own page (`/socials/youtube/:id`,
  `src/pages/socials/YouTube.jsx`). The overview lists the sections and is where
  channels are connected / renamed / disconnected. Renaming writes
  `youtube_channels.label` (`POST /api/youtube/rename`); the real channel title
  is kept underneath and shown as the fallback (`channelLabel()` in
  `src/lib/helpers.js`), so several YouTube channels stay distinguishable.
  Per-user, **multi-channel** analytics — nothing is hardcoded to one channel.
  "Connect channel" runs a Google OAuth flow reusing the app's OAuth client with
  its own redirect URI (`/api/youtube/callback`) and read-only scopes
  (`youtube.readonly`, `yt-analytics.readonly`); whatever channel(s) the account
  owns are upserted into `youtube_channels`. Analytics are **pulled on request**
  (load, range change, Refresh): views / watch hours / net subs totals + daily
  series over 7d|28d|90d|1y, charted. Logic in `backend/youtube.js`
  (Workers-compatible, plain fetch + `node:crypto`; tokens live on the row and
  are refreshed server-side, never sent to the browser). The channel list is
  fetched once app-wide by `WorkspaceProvider` (`socials`) so the sidebar and
  the pages share it; range persists via `user_settings.ui_preferences.youtube`.
  A compact roll-up of the same data sits in the dashboard's middle column.
  **Instagram** is a second platform in the same modular shape: every connected
  account is its own renameable section (`/socials/instagram/:id`,
  `src/pages/socials/Instagram.jsx`, sidebar entry labelled `@handle` unless
  renamed). It uses *Instagram API with Instagram Login* (no Facebook Page), so
  only **Business/Creator** accounts work. Logic in `backend/instagram.js`
  (Workers-compatible; env `INSTAGRAM_APP_ID` / `INSTAGRAM_APP_SECRET` /
  `INSTAGRAM_REDIRECT_URI`, optional `INSTAGRAM_API_VERSION`): code → short-lived
  → 60-day token, refreshed on use when <20 days remain (an account unopened for
  60 days must be reconnected). Analytics ranges are **7d/14d/30d** — Instagram
  serves ~30 days of account insights per request. Totals (views, reach, accounts
  engaged, interactions, likes/comments/shares/saves, profile-link taps) are
  `total_value` calls (`impressions` is retired); daily reach and new followers
  are series (`follower_count` needs 100+ followers); recent posts carry per-post
  insights. Anything Instagram doesn't return comes back as `null`/`notes` and
  renders as "—" — one unsupported metric never blanks the page.
  **The overview shows each platform independently** (`SocialPlatformSection`,
  `SocialAccountCard`): one platform being unconfigured or erroring never hides
  the other. `lib/socialPlatforms.js` (import-free) is the registry for platform
  names/icons/paths and `socialSections()`, which feeds the sidebar and command
  palette — add a platform there first. `WorkspaceProvider` exposes YouTube as
  `socials.channels` and Instagram as `socials.instagram` (`{ ready, accounts,
  error, rename, disconnect }`), loaded with `allSettled`. Chart dates are
  date-only strings: parse with `parseLocalDate`, never `new Date('YYYY-MM-DD')`.
  Tests: `tests/instagram.test.mjs` (fake Meta + Supabase behind global fetch),
  `tests/socialPlatforms.test.mjs`.
## Design System (Obsidian Black by default)
```css
:root {
  --bg-base:#070809; --bg-surface:#101215; --bg-elevated:#191c20;
  --border:#24282d; --border-bright:#343a41;
  --accent:#f52229; --accent-dim:rgba(245,34,41,.12); --accent-glow:rgba(245,34,41,.25);
  --text-primary:#edf1f5; --text-secondary:#adb5bf; --text-muted:#828b97;
  --font:'Inter',sans-serif; --radius-sm:6px; --radius-md:8px; --radius-lg:12px;
  --transition:150ms ease;
}
```
Glass-morphism `.card`, `pulse-border` + `breathe` animations, 11px uppercase
section labels, 13px body. Accent is swappable per user (Settings) — never
hardcode `#f52229` in components; use `var(--accent)`. Shared styles live in
`src/styles/components.css`; reuse `.btn .input .card .badge .list-row
.edit-row .toolbar .segmented .switch` etc. before inventing new ones.

**Themes, glass backgrounds and looks.** A theme (`lib/themes.js` + `themes.css`) sets colours; a glass
background (`lib/glass.js` + `glass.css`, artwork in `src/assets/*.svg`) sits behind the Glass finish; a look
(`lib/looks.js`) picks a theme, background and accent together. A new theme also needs its id and base colour in
the inline script in `index.html`, and a light one must join the light-theme `:is(…)` lists in both CSS files.
A new background needs `--veil-dark` / `--veil-light`: the tint that keeps secondary text at 4.5:1 on its
brightest pixel under dark themes and its darkest under light ones. Keep artwork smooth: no paper or weave texture.
**Glass translucency** (Settings → Appearance, `GlassClarity.jsx`): `ui_preferences.appearance.translucency`, 0–100, 50 by
default, no migration. `App.jsx` puts it on the root as `--clear`; `glass.css` derives sheet fill, blur and text mixes from it.
The limits there keep text at 4.5:1 at every setting, so re-measure if you change them. Drive and the book reader are outside it.

## API Surface (`/api/*` — identical in Express and the Worker)
- `GET  /api/health`
- `POST /api/ai/chat` (NDJSON stream) · `POST /api/ai/supplement-analyze` · `POST /api/ai/interaction-check` ·
  `GET /api/ai/usage` — all Supabase-token auth with per-user limits (see "AI access + spend limits"; logic in `backend/ai.js`)
- `GET  /api/finance/prices?tickers=A,B` · `GET /api/finance/history?ticker=&scale=` ·
  `POST /api/finance/portfolio-history` `{ holdings:[{ticker,shares}], scale }`
  (Yahoo Finance, no key; scales 1D/1W/1M/3M/6M/1Y/5Y/ALL)
- `GET  /api/calendar/status|connect|callback|calendars|events` ·
  `POST /api/calendar/disconnect|events` · `PATCH|DELETE /api/calendar/events/:id`
  (auth = Supabase access token via `Authorization: Bearer` or `?token=`)
- `POST /api/ical/events` — read-only .ics feeds (see Calendar note; `backend/ical.js`)
- `GET /api/caldav/status` · `POST /api/caldav/connect|disconnect|calendars|list|create|update|delete` —
  iCloud Calendar read + write (Bearer auth; one dispatcher in `backend/caldav.js`)
- `POST /api/nutrition/log` — external clients; auth = per-user API key
  (`Authorization: Bearer ctp_…` or `X-API-Key`), logic in `backend/nutritionApi.js`
- `GET /api/youtube/status|connect|callback|analytics` ·
  `POST /api/youtube/disconnect` (Supabase-token auth except OAuth callback;
  logic in `backend/youtube.js`)
- `GET /api/instagram/status|connect|callback|analytics` ·
  `POST /api/instagram/rename|disconnect` (Supabase-token auth except the OAuth
  callback, which redirects to `/socials?instagram=connected|error`; logic in
  `backend/instagram.js`, routes in `backend/routes/instagram.js` + `worker/index.js`)
- `GET /api/sheets/status|connect|callback|list|meta|values` ·
  `POST /api/sheets/disconnect|cell|append|delete-rows|create`
  (Supabase-token auth except the OAuth callback; logic in `backend/sheets.js`
  — Google Sheets-backed CRM)

## Deployment — ONE story: Cloudflare
- `worker/index.js` is the production backend; it reuses the modules in
  `backend/` (claude.js, google.js, finance.js). `wrangler.jsonc` serves
  `./dist` as SPA assets with `run_worker_first: ["/api/*"]` + `nodejs_compat`.
- Deploy: `npm run deploy` (clean tree + build + tests + `wrangler deploy`; see "deploy gate"). Secrets via
  `npx wrangler secret put` — list in wrangler.jsonc header and `.env.example`.
- Local dev stays Vite + Express (`npm run dev` + `npm run server`).
- **If you add an API route, add it to BOTH `backend/routes/*` and
  `worker/index.js`, keeping logic in a shared `backend/*.js` module.**

## Rules — Agent Must Follow
1. Read this file + `supabase-schema.sql` before writing code.
2. No Tailwind/Bootstrap/MUI/etc. Pure CSS custom properties only.
3. Supabase via `src/lib` only; Claude via `backend/claude.js` only.
4. Every feature is per-user: rely on RLS + `user_id default auth.uid()`;
   never write code that shows one user's data to another; never seed demo data.
5. One component per file; check what exists before creating files (see Feature Map).
6. Every page must be visually complete (empty states, not blank) and styled
   with the design system.
7. Backend code must stay Worker-compatible (rule 6 under Architecture) and be
   registered in both route tables.
8. Schema edits are idempotent, appended to `supabase-schema.sql`, added to the
   RLS loop, and called out to the user (they re-run the file in Supabase).
9. Model string `claude-sonnet-4-6` is correct — leave it unless the owner asks.

## Productivity + Knowledge Base update
- Context sync: `GET/POST /api/knowledge/notes` uses revocable `ctpk_` keys
  (`knowledge_api_keys`, browser-owned RLS). Shared backend logic is in
  `backend/knowledge.js`, registered in Express and Worker. The service-role
  writer derives ownership from the key and calls an atomic, version-checked
  `save_context_note` RPC. Never accept user_id from external payloads.
- Knowledge edits autosave after one second, with local draft recovery,
  Realtime and periodic refresh, and optimistic concurrency. Keys and the
  requested Prompts initializer are in Knowledge Base → Context sync.
- `tools/ctrlpanel-mcp.mjs` exposes read_context, save_context, and
  initialize_prompts over local stdio MCP. See `docs/context-sync.md` for
  deployment, client configuration, API contract, and activation limitations.
- Calendar is a month/week overview with a selected-day agenda
  (`src/pages/Calendar.jsx`, `src/lib/calendarView.js`). Google events are read for the
  visible range; **event writes go to iCloud over CalDAV** (see "iCloud Calendar read +
  write" at the top) — Google and .ics feeds stay read-only on this page. Date-only and overnight events use local-day overlap.
  **iCal feeds** (Calendar → Feeds): read-only `.ics` / `webcal://` URLs (iCloud "Public
  Calendar" links etc.) saved in `user_settings.ui_preferences.calendar.feeds`
  `[{id,label,url,color}]` — no schema change, no OAuth. Colours come from a curated
  palette (`FEED_COLORS`); a new feed takes the nearest swatch to its own
  `X-APPLE-CALENDAR-COLOR`, and the Feeds dialog has a per-feed picker.
  `POST /api/ical/events` `{feeds,timeMin,timeMax,tz}` (Supabase-token auth; POST so the
  secret URL stays out of logs) → `{events,feeds:[{id,ok,count,suggestedColor?,error?}]}`;
  logic in `backend/ical.js` (Workers-compatible; hand-written parser: RRULE/EXDATE/RDATE,
  RECURRENCE-ID overrides, TZID via Intl, floating times use the viewer's `tz`; a repeating
  event longer than its own interval is shown as a 1h marker). The server refuses non-https,
  IP-literal, localhost/internal hosts and re-checks every redirect hop.
  `useCalendarEvents` (dashboard/projects) merges feeds in. Not yet fed to the Master
  Controller snapshot (`mcTools.js`).
  **Week view = time grid** (`CalendarWeekGrid.jsx`, pure layout in `lib/weekLayout.js`): 6 AM–12 AM
  vertical axis, events positioned/sized by duration, side-by-side lanes for overlaps, now-line,
  all-day row, per-day booked bar; hour height fits the window (min 30px). The page opens on Week.
  **Time-blocking To Do tasks** (`TaskTray.jsx`, `useTaskPlanner.js`, pure `lib/taskBlocks.js`):
  drag a task from the tray (or ⚡ "next free slot", or the task dialog's exact time) onto the
  grid; snaps to 15 min and magnetises to neighbouring event edges, ghost shows the landing
  slot/conflicts; blocks can be dragged, resized from the bottom edge, ticked off (moves the task
  to its board's Done column) or removed. Blocks live in
  `ui_preferences.calendar.blocks` `{taskId:{start,mins}}` (no schema change; stale ids for deleted
  tasks are ignored). Move to `tasks` columns if it ever needs querying server-side.
  **Dashboard `schedule` panel is now the Day Plan** (`DayPlanPanel.jsx`): Now/Next card, booked/free
  stats, a 1-column `CalendarWeekGrid` (same drag/resize/snap), and "Needs a time" tasks with ⚡.
  **Task rows in other dashboard panels (To Do board columns, Due Soon, Today) drag onto the Day Plan**:
  the in-flight drag is a module-level store (`lib/taskDrag.js`, `useTaskDrag()`), because source and
  target are different panels; rows opt in with `useTaskDragSource()` (`lib/useTaskDragSource.js`:
  `dragProps(task)`, `rowClass(task)`, `plannedAt(task)` → clock marker). Re-dragging a planned task
  moves it and keeps its length. Overlapping blocks (task/task or task/event) stack side by side via the
  `weekLayout` lanes; the drop ghost previews its lane ("Beside N items") instead of warning.
  Tests: `tests/ical.test.mjs`, `weekLayout.test.mjs`, `taskBlocks.test.mjs`, `taskDrag.test.mjs`.
- Generic section headings are visually hidden but retained for accessibility.
  To Do's board selector is the heading; shared chrome uses restrained surfaces,
  inset segmented controls, and reduced-motion-aware transitions.
- `/knowledge` is the private Markdown library (`src/pages/KnowledgeBase.jsx`).
  `knowledge_notes` is defined at the end of `supabase-schema.sql`; apply that
  migration before using the feature. RLS checks note ownership and project ownership.
- Editor: write/split/read, GFM tables and tasks, formatting controls, Ctrl+S,
  explicit save status, conflict detection, folders, tags, pins, Markdown file
  import/export, `[[wiki links]]`, backlinks, and rename aliases.
- Graph: whole library or filtered notes, pan/zoom, keyboard-selectable nodes.
  Project Detail → Knowledge embeds the same library with a project-scoped graph.
  Assign notes using the Project field. Existing project Notes remain accessible.
- The dashboard defaults to work panels and Knowledge Base. Customize → Work
  layout restores this layout. Unmodified old defaults migrate automatically.
- Nutrition is a plain log; the former social module and macros/water panels
  are retired. Historical data is retained.
- **Command palette** (Ctrl/⌘+K, topbar "Search or add"): `src/components/CommandPalette.jsx`
  (provider + overlay, mounted once in `App.jsx`) over the pure `src/lib/commandPalette.js`
  (ranking, `parseCapture`, `formatDue`, `PAGES` — keep it import-free so `node --test` can load it).
  Jumps to pages/projects/boards/CRM/channels/notes/tasks, ticks today's habits, and
  captures tasks: `Call dentist @fri !high` (`@today|tomorrow|mon…|3d|2w|9/14|YYYY-MM-DD`,
  `!urgent|high|med|low`), Ctrl+Enter adds as a task from anywhere. Task/note/habit data is
  prefetched and cached for the shell's lifetime; writes patch the cache and call
  `notifyDataChanged(table)` (`useData.js`) so mounted `useRows`/`useCrud` reload.
  New destinations only need an entry in `PAGES` or the item list in the palette.
- **Today layout** (default dashboard): panels `today_tasks` (overdue + due-today tasks, one-click
  complete with Undo, capture box that understands `@date`/`!priority` and defaults to due today) and
  `today_habits` (checklist, progress bar, live streaks via `currentStreak` in `habits.js`), registered
  in a new "Today" picker group. `LAYOUTS` in `dashboardPanels.jsx` holds the `today` and `work`
  presets (Customize → Today layout / Work layout). `normalize()` in `Dashboard.jsx` moves a saved
  layout that is still the untouched Work layout (no panel heights/settings) to Today.
  `doneColumn(board)` / `taskRowFromCapture()` in `src/lib/commandPalette.js` are shared by the
  palette and the Today panel.
- **Dates — never use `toISOString().slice(0, 10)` for a day.** It is UTC, so after ~8pm in the US it
  names tomorrow. Use `dayKey(date)` (`helpers.js`, re-exported by `habits.js`) for "today"/per-day
  keys and `parseLocalDate(str)` for date-only strings from the DB (due dates, transaction dates).
- **Themes** (Settings → Theme): Obsidian Black (default, tokens in `globals.css`), Crimson, Midnight, Graphite,
  Forest, AMOLED, Glass, Light and System. **Glass** (light) keeps content on solid white cards, frosts the chrome,
  floats the topbar over the scrolling content on desktop — rules in `docs/glass-theme.md`, CSS at the end of `themes.css`. A theme only overrides surface/border/text tokens
  (`src/styles/themes.css`, applied as `<html data-theme>` by `src/lib/themes.js`); the accent stays
  the user's own pick. Saved in localStorage (`ctrlpanel-theme`, painted before first render by an
  inline script in `index.html` — keep its id list in sync) and `ui_preferences.appearance.theme`.
  **Never hardcode a surface/border/text colour** in CSS or JSX (charts use `var(--border)` etc.);
  use the tokens or the theme breaks. `tests/themes.test.mjs` enforces a complete token set and
  WCAG contrast (primary 7:1, secondary 4.5:1, muted 3:1) for all themes. Racing Red replaces the former Red swatch.
  `resolveAccent` handles the legacy Red value without rewriting user rows.
  The signed-out home page (`Landing.jsx`, `landing.css`) uses fixed brand tokens and local-only demo state.
- **Phone layout** (`src/styles/mobile.css`, loaded after `components.css`/`themes.css`): below 760px
  (`MOBILE_QUERY` in `src/lib/useMediaQuery.js` — keep the CSS in sync) the sidebar is an off-canvas
  drawer opened by a topbar hamburger (`App.jsx` owns `navOpen`; closes on route change, backdrop, Esc).
  On phones/touch (`pointer: coarse`) the Master Controller hover dock becomes a 52px floating button,
  controls get ≥40px targets and 16px inputs (no iOS zoom), and CRM cells edit on a single tap.
  Dashboard columns already stack below 1100px. New pages must not overflow at 375px.
- **Installable app (PWA)**: `public/manifest.webmanifest` (+ shortcuts), icons generated by
  `node scripts/make-icons.mjs` into `public/icons/` (maskable included) + `public/favicon.svg`,
  per-theme `<meta name="theme-color">` (inline script in `index.html` + `themes.js`, kept in sync by a
  test), `OfflineBanner`. `public/sw.js` (registered by `src/lib/registerSW.js`, **production only**)
  caches only the app's own code (index.html shell, hashed `/assets/*`, icons) and the font/icon CDNs.
  It **never** touches `/api/*`, Supabase, Google, any other cross-origin host, or non-GET requests —
  `tests/pwa.test.mjs` runs it in a sandbox to enforce that. Bump `VERSION` in `sw.js` to drop old caches.
- **Routes** live in `src/routes.jsx` (`appChildren`), shared by `main.jsx` and the test harness.
  **Every page is `React.lazy`** (its own chunk) — never import a page statically; add a new page to
  `loaders` there (and to `pageLoaders` for idle prefetch). First visit = shell + the page you open
  (~157 kB gzip; budget 200 kB, enforced by `tests/architecture.test.mjs` after `npm run build`);
  `node scripts/bundle-report.mjs` shows initial vs lazy. `vite.config.js` splits `react-vendor` and
  `supabase` for long-term caching. Heavy libs (recharts, markdown via `LazyMarkdown`, Excalidraw,
  mermaid) must stay out of the entry path. `lib/prefetch.js` warms every page chunk while idle after
  sign-in (skipped on data-saver/2G), and the service worker caches them at runtime, so visited or
  prefetched pages work offline.
- **Crash containment**: `ErrorBoundary` wraps each page inside the shell (`resetKey={pathname}`), so a
  throwing page shows a "Try again / Reload" panel while the sidebar, topbar and palette keep working;
  `RouteError` is the router `errorElement` for shell failures. A lazy chunk that fails to load (offline,
  or a deploy removed the file) auto-reloads once per 30s, then shows a reload-only message
  (`src/lib/errors.js`). Knowledge notes are normalized at the boundary (`lib/noteShape.js`) so a row
  missing `tags` can't crash the page.
- **Cross-links** (`src/lib/links.js`, no new columns): project → `todo_board_id` → tasks; notes via
  `knowledge_notes.project_id`; events match a project by name in the title. Project chips appear on
  To Do cards (All Boards view), Today rows, palette results and the Knowledge list; a
  project's own board links back to it; the task editor has a Project picker (moves the task to that
  project's board); the Project page has "Coming up" and "Knowledge" roll-ups. `src/lib/boards.js`:
  "All Boards" shows every custom column too, and cards can only be dropped in a column their board has.
- **AI one-taps** (`src/lib/prompts.js`, `AI_ACTIONS`): Plan my day / What's overdue?
  from the palette ("Ask"), the Master Controller empty state, the dock quick button, the Today
  panel's ✨ button. They only send a prompt (the MC already has the snapshot and
  read tools); they never change data unasked. The palette sits inside `MasterControllerProvider`.
- **Toasts**: `useToast()` from `src/components/Toaster.jsx` (`toast('Saved')`,
  `toast({ tone:'error', message, action:{label,onClick} })`); styles in `src/styles/overlays.css`.
- Run `node --test tests/*.test.mjs` and `npm run build` for verification.

## CRM Sheets (service account) — read + edit
- CRM pages need an attached Google Sheet; the CRM overview lists pages. Auth is a Google **service
  account** (no OAuth — see `backend/sheets.js` header for why). Credentials: `GOOGLE_SERVICE_ACCOUNT_JSON`
  (whole key file, raw or base64) or `GOOGLE_SERVICE_ACCOUNT_EMAIL` + `GOOGLE_SERVICE_ACCOUNT_KEY`.
  Set `CRM_SHEETS_OWNER_ID` to the single owner's Supabase Auth UUID in Express and Worker before release.
  All CRM Sheets actions require this verified owner, including setup and scheduled workspace reads.
  The dedicated account's Google shares define the owner's workbook set. Only share intended files.
  CRM board records and user-supplied IDs do not grant access. Finance keeps its own owner checks.
  `LinkSheetModal` shows step-by-step setup when unconfigured and a **live connection check**
  (`GET /api/sheets/check`: signs in, then probes the API, so a bad key / disabled API / not-shared
  each give their own message). Recommend sharing as **Viewer** (read-only) or **Editor** (edit here).
- `backend/sheets.js` throws typed `SheetsError`s (`not_configured`, `auth`, `api_disabled`, `not_shared`,
  `read_only`, `tab_missing`, `rate_limited`, …) which the API returns as `{ error, code }` and the UI
  reads from `err.code`. **One dispatcher, `handleSheetsRequest`, serves both Express
  (`backend/routes/sheets.js`) and the Worker** — add routes there, never in two places.
  Reads use `FORMATTED_VALUE` (dates/currency as Sheets shows them), cap at `MAX_ROWS` (10,000) with
  `truncated: true`, de-duplicate headers (`Name (2)`), drop blank rows; rows are `{ row, cells }`.
- `CrmSheet` (+ pure `src/lib/sheetsTable.js`, cache `src/lib/sheetsCache.js`): instant paint from a
  stale-while-revalidate cache then background refresh (also on window focus), 200-row paging,
  search/filters/sort (numbers, currency, dates), clickable email/phone/URL cells, inline cell edit
  (double-click / Enter; Tab, Esc, blur), Add row, multi-select Delete. A write that Google rejects as 403
  flips the page to a **View only** state (`read_only`). Bulk delete re-reads the sheet and aborts if the
  selected rows moved (`staleSelection`) — rows shift when the sheet is edited elsewhere.
- Tests: `tests/sheets.test.mjs` runs the backend against a fake Google (real RS256 key; the fake token
  endpoint verifies the JWT signature); `tests/sheetsTable.test.mjs` covers the table logic.
- Page rename, spreadsheet replacement, and page deletion live in the page options menu. Existing local
  crm_contacts rows are retained; no database migration is needed.

## Context network and linked notes
- Context opens at `/context`; `/knowledge` redirects with the query and hash preserved. The project Context tab scopes the same workspace to one project.
- `KnowledgeGraph` projects deterministic 3D note positions from the note ID and folder. Explicit wiki links produce edges. Click a star to preview it, then Edit to open the Markdown editor. Drag or use arrow keys to orbit, Shift-drag to pan, and scroll or pinch to fly. Fit all restores the camera.
- The library accepts nested folders and note drops. Empty folders persist in scoped UI preferences. The editor stores Markdown through the version-checked note writer, keeps local drafts, and inserts stable ID-based wiki links from autocomplete.
- `tools/ctrlpanel-file-sync.mjs` is a local-only filesystem bridge through the existing
  Context Sync API. It is scoped to the seven top-level Confuzed Guy context files;
  symlinks resolve canonical Obsidian content. Scripts, exports, templates, credentials,
  other channels and Viridian are excluded. See `docs/context-sync.md` for operation,
  conflict protection, the installed Windows task and revocation. No schema change.

## Finance Sheets source of truth
- **Finance is one page**, `/finance` (`components/FinanceDashboard.jsx`, `lib/useFinance.js`, styles `finance.css`):
  Overview (hero, key metrics, assets-over-time + allocation charts, insights), then numbered
  `FinanceSection` blocks 01 Assets, 02 Cashflow (month picker, budget categories, income, transactions),
  03 Investing (market context, investment accounts, positions) and 04 Goals. A jump nav and the ids
  `#overview|#assets|#cashflow|#investing|#goals` scroll to a block once the workbook has loaded; link with
  `/finance#cashflow`, not a sub-path. The old `/finance/networth|budget|investing|debt` routes only redirect to
  those anchors (`routes.jsx`). Finance is a plain top-level sidebar link with no sub-pages; the command palette
  has entries per section. Investment/Crypto accounts show under Investing, every other asset under Assets.
  Section cards use `h3` under the section's `h2`. Five `FinancePanel` variants are in the dashboard registry; existing saved finance
  panel IDs still work. Keep the main dashboard card-less.
- `lib/financeSheet.js` is the shared, import-free workbook contract and calculations.
  Accounts, Income, Budget, Transactions, Holdings, History and Goals are read by
  exact row-one headers, and edits find permanent IDs after a fresh read. Blank
  balances stay unknown; gross income is excluded from net planning; cash reserve
  excludes investments/receivables. Holdings are positions within account totals,
  never additional assets. Prices are recorded values, not live market quotes.
  `FinanceMarket` retains the existing Yahoo quotes/history as separate market
  context (10-second quote refresh), without overwriting workbook prices.
- `backend/financeSheets.js` uses the existing Sheets service account but validates
  the hidden `_CTRLpanel` owner_email against the verified session on EVERY request.
  DB connection metadata uses the session's anon/RLS token, never service role.
  Generic CRM Sheets routes also enforce the finance ownership marker and block
  finance writes. Keep both access paths protected.
- Connection metadata lives in `ui_preferences.finance`; no schema migration.
  Debt is permanently excluded from the app's presentation, including navigation,
  search, dashboard panels and account editor options. Older `includeDebt:true`
  preferences are ignored; there is no Finance debt toggle in Settings.
  Snapshot writes preserve the workbook's full net worth; display history adds its
  recorded debt back to derive assets. The workbook's original data stays intact.
  Historical Supabase finance rows are retained and not mixed with sheet values.
  Master Controller finance reads use the workbook. MC finance
  writes direct the user to Finance, rather than mutating legacy DB records.
- See `docs/finance-sheets.md` for headers, definitions, setup, API and concurrent
  edit limitations. Tests: `tests/financeSheets.test.mjs`.

## Nutrition photo logging + custom GPT
- `NutritionSettings` provides timezone preferences, generated OpenAPI + GPT
  instructions, hashed key creation/revocation, and a read-only connection check.
- `NutritionMealEditor` supports mobile camera/gallery and plain meal descriptions.
  Nutrition values are read-only estimates; corrections re-analyze the input.
  No manual macro fields. Changing input invalidates the estimate before saving.
  Token-based analysis cost is shown. Photos go to the desktop model or Claude but are not persisted.
  `backend/claude.js` is the only Claude vision caller and keeps `claude-sonnet-4-6`; the desktop path is above.
- `backend/nutritionApi.js` has one dispatcher used in Express + Worker: public
  `/openapi.json`, session `/status` + `/analyze`, key-auth `/check` + `/log`.
  External ownership comes only from the key. Native writes remain anon/RLS.
- Shared validation/local-day calculations: `lib/nutrition.js`; setup contract:
  `lib/nutritionIntegration.js`. Save `ui_preferences.nutrition.timeZone` before
  connecting a GPT. Retry ids use existing UUID constraints; no schema migration.
- Nutrition refreshes external uploads on focus/visible intervals; checked writes
  in `lib/nutritionClient.js` never claim success on a failed database save.
- See `docs/nutrition-photo-logging.md`; tests: `tests/nutrition.test.mjs`.

## Dashboard panel options
- Nutrition is available in Customize → Add panel → Health: today’s calories,
  macros and goal progress, recent meals, and shortcuts to photo/text meal logging.
  It uses the saved meal timezone and the same refresh/validation helpers as the
  Nutrition page, so GPT uploads appear while the dashboard is open.
- Instagram is an optional panel too; its account and range selections
  persist per panel instance. Existing layouts
  are preserved — additions are choices in the picker, not forced defaults.
- When adding a feature with a useful dashboard summary or frequent action,
  include its self-contained panel and a `PANELS` registry entry with a stable
  `id`, `title`, `description`, `icon`, `group`, and `Component`. The picker derives
  its groups and searches from this registry automatically. Never add placeholder
  panels for features that do not exist or seed data to make a panel look full.

## Dashboard task capture and sidebar visibility
- Every Task Board Column panel has `TaskQuickAdd`; Quick Add also selects a board
  and category. `lib/taskQuickAdd.js` validates the target, supports the existing
  `@date` / `!priority` capture syntax, and checks the database write before clearing
  the draft. Successful writes notify all mounted task readers via `notifyDataChanged`.
- Customize sidebar (footer) and Settings → Sidebar sections share `SidebarVisibility`.
  Visibility is saved through the existing atomic preference RPC in
  `ui_preferences.sidebarVisibility` (route paths and stable `folder:*` IDs; only
  explicit `false` hides an entry). `lib/sidebarNavigation.js` supplies both the full
  choices and the filtered navigation for expanded, rail and phone modes. Settings
  remains accessible; hiding a section never removes its dashboard panels or data.
- No schema migration. Tests: `taskQuickAdd.test.mjs`, `sidebarNavigation.test.mjs`.
