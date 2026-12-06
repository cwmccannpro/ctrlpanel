# Kimi in CTRLpanel

Setting the server-only `MOONSHOT_API_KEY` switches Master Controller chat, supplement analysis, interaction checks, and cloud meal estimates to Kimi K3.1 Pro. The desktop model still gets first shot at meal estimates when it is available. With the Moonshot key unset, the existing Claude configuration serves cloud AI.

## Activate

1. Create a billed API key in the [Kimi Open Platform](https://platform.kimi.ai/).
2. Apply [the workspace review migration](../migrations/20261206-kimi-workspace-reviews.sql) to Supabase if the database does not already have it.
3. Set `MOONSHOT_API_KEY` and `KIMI_REVIEW_OWNER_ID` as Cloudflare Worker secrets. The owner ID is your user's UUID from Supabase Authentication → Users. With the owner ID set, Kimi and workspace reviews are limited to that account. Other accounts use their existing Claude configuration.
4. Deploy through the normal CTRLpanel deployment gate. In Dashboard → Customize → Add panel → Today, add **Suggested next task** to the desired layout. Select **Run review** to verify the first result.

For local testing, place the same variables in the private `.env` file and restart Express. Use **Run review** to run it on demand. Cloudflare's existing 15-minute trigger drives the production schedule. CTRLpanel uses 8 AM and 9 PM in `America/New_York`, deduplicated by Eastern date and review period.

## Review scope

Each review sends a bounded, read-only snapshot to the Moonshot API. It includes open To Do work, upcoming calendar events, CRM rows, projects, recent Context notes, habits, Health, reading progress, cached Socials metrics, and connected Finance totals. Google Calendar, iCloud, saved calendar feeds, and Google Sheets-backed CRM use their existing connections. Sheets CRM review samples up to four linked boards, their saved tabs, and recognized business and follow-up columns.

The snapshot omits connector credentials, contact phone/email fields, files, drawings, message bodies from outside CTRLpanel, and full historical exports. The model selects one grounded action and CTRLpanel resolves its source link. Expand **Workspace review** in the widget for the summary and coverage. Reviews share the existing server AI spend limits. Results stay private to the configured owner and are pruned after 14 days when a new review succeeds.
