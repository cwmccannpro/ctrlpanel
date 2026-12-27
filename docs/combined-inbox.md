# Custom combined Inbox

CTRLpanel owns the Inbox UI and provider adapters. Each account connects directly to its provider; there is no external inbox service, intermediary subscription or separate inbox server.

`/inbox` is a read-only view. It loads the latest 20 inbox emails, SMS messages or conversations per connected account, on entry or Refresh. The reader shows recent text and opens the original app for replies and attachments. It never marks messages read, sends messages, buys a number or alters existing provider webhooks. No message bodies are cached in our database or local storage.

## Supported connections

Users open **Inbox → Connections**, choose **Connect Google/Microsoft/Instagram/Facebook**, sign in and approve access. Developer app configuration is done once by the installation owner. Client IDs, secrets and callbacks never appear in the user connection dialog. Text messages are the one exception to sign-in buttons: Twilio has no sign-in page, so **Connect phone number** asks for the owner's own Twilio key. `/api/inbox/status` exposes only provider names, IDs and availability.

Revoked/expired account grants show **Reconnect** in the Inbox alert and account list. Reconnect signs the target account into the OAuth state, supplies a mail login hint where supported, and verifies the returned account identity before replacing credentials. Choosing a different account leaves the original credential untouched. Temporary failures show **Retry** instead. Saved connections are labeled Connected only after the feed was successfully checked.

| Connection | Direct integration | Requirements |
| --- | --- | --- |
| Gmail | Google OAuth + Gmail REST API | Gmail API enabled; mail-read consent; multiple accounts supported |
| Outlook/Microsoft 365 | Microsoft OAuth + Graph | Delegated mail access; tenant consent where required |
| Instagram DMs | Instagram Login + Instagram Graph conversations | Professional account; Meta app with message permission; separate from Socials analytics |
| Facebook Messenger | Facebook Login + Page conversation API | Page messaging role; authorize the Pages you want to connect |
| SMS | Twilio Messages REST API | Existing SMS-capable Twilio number and dedicated API key |

Facebook's official Page API does not expose a personal Messenger inbox. Instagram messaging requires a professional account. Twilio connects a provider-hosted phone number; it does not mirror the SMS history from an existing iPhone or Android phone. A personal-phone integration requires a separate device-specific bridge. Do not port or change a personal number without an explicit decision from the owner.

Twilio charges for phone service and usage. No number is purchased by this implementation. The Inbox itself adds no subscription. Provider app setup, approval and hosting costs can still apply.

## Server and database setup

1. Apply `migrations/20261209-combined-inbox.sql` (also included in `supabase-schema.sql`). It is safe to re-run and updates an earlier local provider constraint without deleting accounts. The `inbox_accounts` credential table has RLS enabled, no browser policy, and no grants to anon/authenticated roles. Server reads and writes also constrain `user_id` to the verified session owner. Unsupported legacy provider rows are ignored.
2. Set backend Supabase URL, anon key, service-role key and `FRONTEND_URL`. Never put provider secrets in `VITE_` settings.
3. Configure the providers you use:

Run `node tools/inbox-setup-check.mjs` on the operator's machine to list missing server settings and the callbacks to register, without printing any credentials. This checks configuration presence, not live provider permissions or database grants. Use the provider-specific checklist below for one-time consent/app setup. Sign in with a real account to verify each enabled provider after configuring it.

| Provider | Server settings | Registered callback path |
| --- | --- | --- |
| Gmail | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` (or the `INBOX_GOOGLE_CLIENT_*` pair), `INBOX_GOOGLE_REDIRECT_URI` | `/api/inbox/gmail/callback` |
| Outlook/Microsoft 365 | `MICROSOFT_CLIENT_ID`, `MICROSOFT_CLIENT_SECRET`, `INBOX_MICROSOFT_REDIRECT_URI` | `/api/inbox/outlook/callback` |
| Instagram | `INSTAGRAM_APP_ID`, `INSTAGRAM_APP_SECRET`, `INBOX_INSTAGRAM_REDIRECT_URI` | `/api/inbox/instagram/callback` |
| Facebook | `FACEBOOK_APP_ID`, `FACEBOOK_APP_SECRET`, `INBOX_FACEBOOK_REDIRECT_URI` | `/api/inbox/facebook/callback` |

Use an exact absolute callback such as `https://YOUR-APP/api/inbox/instagram/callback`. The connection must start on the callback's hostname. HTTPS is required except for provider-permitted localhost development. Register the additional Inbox callbacks without replacing Calendar, Sheets or Socials callbacks. Meta API calls default to `v27.0`; `INBOX_META_API_VERSION` can explicitly select another supported Graph version.

On production HTTPS origins, all four callback URLs default to `FRONTEND_URL` plus their callback path. The `INBOX_*_REDIRECT_URI` values are optional explicit overrides; localhost development needs explicit registered callback URLs. Callback derivation does not create or configure a provider app automatically.

### Gmail and Outlook

Gmail requests only `https://www.googleapis.com/auth/gmail.readonly`. Enable Gmail API and configure consent/publishing. Gmail read access is a restricted scope. External Google applications left in Testing can issue seven-day refresh tokens for these scopes; finish the appropriate publishing/verification setup or use a suitable internal Workspace application before relying on durable access. No Drive scope is added.

Use a separate Google Cloud project for Gmail and set `INBOX_GOOGLE_CLIENT_ID` and `INBOX_GOOGLE_CLIENT_SECRET` (both, or neither is used). A restricted scope on the shared client can force HTTPS on all its redirect URIs, which breaks localhost Calendar development. Then set the project's [audience](https://support.google.com/cloud/answer/15549945):

- **External, In production** (several Gmail accounts): sign-in shows an "unverified app" warning you can continue past. Google allows this without verification [under 100 users](https://support.google.com/cloud/answer/13464323/).
- **Personal** (one Gmail account): no warning, no verification and no seven-day expiry, but only the account that created the project can connect, and the choice is permanent.
- **Testing**: avoid it. Every connection expires after seven days.

Emails that only contain HTML are shown as extracted text.

Microsoft uses delegated `User.Read`, `Mail.Read` and `offline_access`. Register a Web application accepting the intended personal/organizational account types. Tenant policies may require administrator approval. Keep client secrets on the backend and rotate them before expiration.

### Instagram

Add the Instagram product to your Meta app. Configure Instagram Login and register the Inbox callback. Request `instagram_business_basic` and `instagram_business_manage_messages`. Add the owner's professional account as an authorized account/tester where required. Standard Access covers owned/managed accounts added to the app; serving other accounts can require Advanced Access/App Review. Enable message access in the Instagram account's settings when prompted.

Meta documents only `from` and `to` on messages, so the adapter uses `participants` when returned and otherwise takes names from the messages and requires every message to involve the connected account.

This is a dedicated messaging grant, separate from the Socials analytics connection. OAuth exchanges the short-lived token for a 60-day token and verifies access to conversations before saving it.

### Facebook Pages

Configure Facebook Login and the Messenger use case in your Meta app. Request `pages_show_list`, `pages_manage_metadata`, `pages_read_engagement`, and `pages_messaging`. The signing-in person must have a messaging role on the Page. App Review/advanced permissions may be needed beyond app-role accounts.

Choose the Pages you authorize during Facebook sign-in. CTRLpanel exchanges the user grant for a long-lived user token, derives the selected Page tokens, verifies conversation access, and stores each Page as its own Inbox account. The callback accepts at most 10 authorized messaging Pages per connection to bound upstream work. Page tokens derived from long-lived grants can be durable, but remain revocable; the app does not promise permanent access.

### SMS through Twilio

Open **Inbox → Connections → Connect phone number** and enter the number, Account SID (`AC…`) and an API key SID and secret (`SK…`). In the Twilio Console, the key is created under API keys & tokens. A Standard key works; a Restricted key needs read access to Messages and Incoming Phone Numbers. The form posts to `POST /api/inbox/twilio/connect` (`accountSid`, `apiKeySid`, `apiKeySecret`, `phone`, plus `account` when replacing the key of a saved number, which must be the same number). CTRLpanel validates the key, number ownership/capability and message access before saving anything, and never returns the key. It reads both incoming and outgoing message logs and limits detail reads to the connected number. The server's own `TWILIO_*` settings (business texting) are deliberately not offered here, because registration is open and any account could then read those texts.

#### A2P 10DLC (checked December 2026)

- **Receiving and reading texts: not needed.** Twilio's [unregistered-traffic shutdown](https://support.twilio.com/hc/en-us/articles/14910496447771-Shutdown-of-Unregistered-10DLC-Messaging) covers outbound messages only. This Inbox never sends.
- **Sending from a normal US number (business automations): required.** Unregistered messages to US numbers are blocked with [error 30034](https://www.twilio.com/docs/api/errors/30034). Twilio reports that after accepting the message, so CTRLpanel can show a text as sent when the carrier never got it.
- **One registration per business.** [Each client needs its own brand and campaign](https://www.twilio.com/docs/messaging/compliance/a2p-10dlc/onboarding-isv); one agency registration does not cover them. The number must be in the sender pool of the Messaging Service linked to the approved campaign.
- **Which type:** a business with an EIN registers as Low-Volume Standard or Standard. Sole Proprietor is only for businesses without an EIN, and allows one campaign and one number. Registration asks for a public website, privacy policy, terms and proof of opt-in.
- **Alternative:** toll-free numbers sit outside A2P 10DLC but need their own [toll-free verification](https://www.twilio.com/en-us/changelog/business-registration-numbers-required-for-toll-free-messaging-p).

Use a dedicated key that you can revoke independently. Twilio handles delivery; the custom Inbox reads those logs directly. The implementation does not request a messaging registration, purchase a number, change delivery URLs or send an SMS.

## Connection reliability

Google and Microsoft access tokens refresh automatically when mail is read. Instagram refreshes when fewer than 20 days remain. Production's existing Worker cron also runs a renewal pass daily at 04:00 UTC, without fetching messages, so Instagram can stay connected while the UI is closed. The pass handles up to 20 upcoming renewals per day. Local Express development renews Instagram on Inbox reads; keep production deployed and its cron enabled for unattended renewal.

Twilio API keys do not need an OAuth refresh; keep the dedicated key active. Facebook uses Page tokens from the long-lived flow. Permissions, user security changes, app settings, revoked keys and provider outages can still require reconnecting. No integration can guarantee zero disconnections. Errors appear per account and preserve the other working feeds. Expired Instagram grants cannot be renewed and require sign-in again.

## Security and behavior

The same Bearer-only dispatcher, `backend/inbox.js`, serves Express and the Worker. OAuth callbacks are the only unauthenticated routes; they require signed ten-minute state plus a matching browser-bound HttpOnly SameSite cookie. Google/Microsoft also use PKCE. Meta uses its confidential-client code flow. Supabase session tokens never enter provider URLs. Optional `INBOX_OAUTH_SECRET` sets a dedicated state-signing key; otherwise the service-role secret signs state.

Provider HTTP requests use fixed official hosts, timeouts and rejected redirects. Errors never echo provider credentials. Meta conversation details must include the connected account among the participants before messages are read. SMS reads verify the number belongs to the selected account. Readers display plain text through React escaping, never executable provider HTML. Unsupported unread status stays unknown; the Unread filter includes only provider-reported unread items. No sending or read-state mutation endpoint exists.

Disconnecting deletes CTRLpanel's saved credentials; messages stay with the provider. Revoke the upstream OAuth grant/API key in the provider's security controls if needed too.

## Validation

Run `node --test tests/inbox.test.mjs`, `npm test` and `npm run build`. Tests use fake upstream APIs and databases. Live OAuth, provider permissions, database grants and device messaging need actual configured accounts to verify. This change does not deploy itself or apply SQL to the live database.

## References

- [Gmail scopes](https://developers.google.com/workspace/gmail/api/auth/scopes)
- [Google OAuth refresh-token expiration](https://developers.google.com/identity/protocols/oauth2#expiration)
- [Microsoft message listing](https://learn.microsoft.com/en-us/graph/api/user-list-messages?view=graph-rest-1.0)
- [Instagram Login and token renewal](https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-instagram-login/business-login)
- [Instagram conversation API](https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-instagram-login/conversations-api)
- [Facebook Page conversations](https://developers.facebook.com/docs/graph-api/reference/page/conversations/)
- [Twilio Messages API](https://www.twilio.com/docs/messaging/api/message-resource)
