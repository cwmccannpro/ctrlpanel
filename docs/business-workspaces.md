# Business workspaces (agency mode)

Any project can run as a business: **Projects → a project → Business** (or leave "Business tools" on in
New project). Each business gets contacts, a deal pipeline, one activity timeline, a lead form, review
requests, Google review management and starter automations. **Agency** (`/agency`, sidebar and palette)
rolls every business up, with a "Needs you" queue; the same queue is the `agency` dashboard panel and the
`business` project widget.

Spec: https://claude.ai/artifact/Tn5FaanCHSEft5R3cZ8bbu (minimal version of Swift Pact's features).

## How it connects to the rest of Ctrlpanel

| Part of Ctrlpanel | Connection |
| --- | --- |
| Projects | A business is a `businesses` row on one project (`project_id` unique). Turning business tools off deletes the business rows but keeps the project and its tasks. |
| Task lists / Calendar | Tasks from automations, setup and the contact panel go to the project's linked board column. When a project has none, a column named after the business is added to a **Clients** board and linked. They show in the project To Do widget, the Calendar task tray (time-blockable), Today and Due Soon. Deals keep `task_id` and link to it. |
| Dashboard | `agency` panel (Work group). |
| Project page | Pipeline, Contacts, Reviews, Automations and Business setup are sections in the project's one section list, beside Dashboard, Excalidraw and Context. |
| Project dashboard | Business widgets: numbers, needs you, pipeline, new leads, reviews, automations. Businesses start from their own default layout (or the one saved with "Use for every business"). |
| Master Controller | Can read businesses, contacts, deals, timeline and reviews; can edit contacts and deals. Moves made there do not fire automations. |
| Command palette | "Businesses" entry (`/projects?kind=business`). |

## Data

`migrations/20261221-business-workspaces.sql` (also appended to `supabase-schema.sql`). All tables are
owner-only ("own rows" RLS) and triggers make every child row belong to a business of the same owner.
`business_google_tokens` is service-role only. Customers never sign in: the public lead form (`/f/:slug`)
and review page (`/r/:token`) call `/api/public/*`, which finds the owner from the slug or token.

## Engine (`backend/business.js`)

* Events: `form_submitted`, `contact_created`, `deal_stage_changed`, `deal_won`, `deal_stale` (cron, once per
  deal per stage after 7 days), `review_received` (Google sync), `review_low_score` (1–3 stars with feedback on
  the review page). The browser may only send the first three kinds, for its own business.
* Each matching automation starts a run in `business_automation_runs`. Steps run until a `wait`; the cron
  (every 5 minutes) picks up due runs. Runs are claimed (waiting → running) so two ticks never double-send.
* Messages go through `business_messages`: texts wait for 8 AM in the business's time zone (quiet hours
  9 PM–8 AM), daily caps 300 emails / 100 texts per business, opt-outs per contact, retries with backoff on
  provider outages. Without provider keys a message is marked `skipped` with the reason, never sent later.
* Review requests always show the Google button. Google's rules forbid steering only happy customers there;
  a low score also gets a private feedback box that creates an Urgent task.

## Setup (one time)

1. Apply `migrations/20261221-business-workspaces.sql` in Supabase.
2. Email: create a Resend account, verify a sending domain, set `RESEND_API_KEY` and `BUSINESS_EMAIL_FROM`
   (for example `notify@mail.yourdomain.com`). Each business's "Replies go to" email becomes Reply-To.
3. Texts: set `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN` and either `TWILIO_FROM_NUMBER` or a number per
   business in Business → Settings. US numbers need A2P 10DLC registration with Twilio.
4. Google reviews: in the Google Cloud project behind `GOOGLE_CLIENT_ID`, enable the My Business Account
   Management, Business Information and My Business (v4 reviews) APIs, request Business Profile API access,
   and add `https://<your-domain>/api/business/google/callback` as a redirect URI. Then each business connects
   its own Google profile from Business → Reviews.
5. Worker cron is `*/5 * * * *` (wrangler.jsonc). The workspace review and inbox renewal keep their old cadence.

Tests: `tests/business.test.mjs` (pure rules plus the engine against an in-memory database).

## One Business section: projects, businesses and channels

Projects and the old Agency page are one page, **Business** (`/projects`). The filter at the top shows All,
Projects, Businesses or Channels. Businesses shows the agency view: the numbers across every business, what
needs you, and one row per business with leads, pipeline, won and rating.

**New** offers three things:

- **New project**: a plain project (tasks, notes, canvas).
- **New business**: a project with the Business tab, lead form, starter automations and setup tasks on the
  Clients board. Choose whether it is a client's business or your own.
- **New channel**: a Shorts channel made with Content Factory. Pick the folder name, engine (animated Shorts or
  clipping), platforms, posts a day and autopilot. Setup tasks land on a **Channels** board column, and the
  Channel tab copies a prompt that sets the channel up when pasted into Claude in the Content Factory folder.
  Content Factory has no API (it is folders plus `Publishing Agent\tools\publisher.mjs` on the desktop), so
  Ctrlpanel can't create the folder itself yet. A desktop bridge that reads `schedule.json` and
  `publish-log.json` would be the next step.

The kind is stored in `projects.kind` (`project`, `business`, `channel`) with channel details in
`projects.channel`. Both come with `migrations/20261221-business-workspaces.sql`. Until that runs, projects still
load and plain projects can still be created; businesses and channels need the migration.
