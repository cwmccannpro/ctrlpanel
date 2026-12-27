// Direct messaging adapters. Plain REST only; shared by Express and the Worker.
const DAY = 86400000;
export const META_PROVIDERS = {
  instagram: { name: 'Instagram DMs', client: 'INSTAGRAM_APP_ID', secret: 'INSTAGRAM_APP_SECRET', redirect: 'INBOX_INSTAGRAM_REDIRECT_URI',
    scope: 'instagram_business_basic,instagram_business_manage_messages', auth: 'https://www.instagram.com/oauth/authorize' },
  facebook: { name: 'Facebook Messenger', client: 'FACEBOOK_APP_ID', secret: 'FACEBOOK_APP_SECRET', redirect: 'INBOX_FACEBOOK_REDIRECT_URI',
    scope: 'pages_show_list,pages_manage_metadata,pages_read_engagement,pages_messaging' },
};
export const MESSAGING_PROVIDERS = ['instagram', 'facebook', 'twilio'];
const fail = (message, status = 502) => Object.assign(new Error(message), { status });
function version() {
  const value = process.env.INBOX_META_API_VERSION || 'v27.0';
  if (!/^v\d+\.\d+$/.test(value)) throw fail('INBOX_META_API_VERSION must be a Graph API version such as v27.0.', 503);
  return value;
}
const graphBase = provider => `https://${provider === 'instagram' ? 'graph.instagram.com' : 'graph.facebook.com'}/${version()}`;
export async function messagingJson(url, options = {}, fetcher = fetch) {
  // Workers reject redirect: 'error'. 'manual' never follows either, and a 3xx fails the ok check.
  const response = await fetcher(url, { ...options, redirect: 'manual', signal: AbortSignal.timeout(15000) });
  const body = await response.json().catch(() => ({}));
  if (!response.ok || body.error) {
    const code = Number(body.error?.code);
    const reconnect = response.status === 401 || response.status === 403 || code === 190 || code === 10 || (code >= 200 && code < 300);
    throw Object.assign(fail(response.status === 401 || code === 190 ? 'Messaging access expired or was revoked. Reconnect this account.'
      : response.status === 403 || code === 10 || (code >= 200 && code < 300) ? 'Messaging access was denied. Check app permissions and reconnect.'
        : response.status === 429 || [4, 17, 32, 613].includes(code) ? 'The provider is limiting requests. Try again later.'
          : 'The messaging provider could not complete the request. Try again.'), { providerCode: code || response.status, code: reconnect ? 'reconnect_required' : 'provider_unavailable' });
  }
  return body;
}
export function metaAuthUrl(provider, query) {
  const params = new URLSearchParams(query);
  // Meta uses a confidential-client code flow with our signed, browser-bound state.
  // Do not advertise PKCE where the provider does not implement it.
  params.delete('code_challenge'); params.delete('code_challenge_method'); params.delete('prompt');
  if (provider === 'instagram') { params.set('enable_fb_login', 'false'); params.set('force_reauth', 'true'); }
  else params.set('auth_type', 'rerequest');
  return `${provider === 'instagram' ? META_PROVIDERS.instagram.auth : `https://www.facebook.com/${version()}/dialog/oauth`}?${params}`;
}
const graph = (provider, path, token, params = {}, fetcher) => messagingJson(`${graphBase(provider)}/${path}?${new URLSearchParams(params)}`,
  { headers: { Authorization: `Bearer ${token}` } }, fetcher);
const identity = value => /^[0-9]+$/.test(String(value || ''));

export async function exchangeMetaCode(provider, code, redirect, fetcher) {
  const p = META_PROVIDERS[provider];
  const params = { client_id: process.env[p.client], client_secret: process.env[p.secret], code, redirect_uri: redirect };
  if (provider === 'instagram') {
    const body = new FormData();
    for (const [key, value] of Object.entries({ ...params, grant_type: 'authorization_code' })) body.append(key, value);
    const shortResponse = await messagingJson('https://api.instagram.com/oauth/access_token', { method: 'POST', body }, fetcher);
    const short = shortResponse.access_token ? shortResponse : shortResponse.data?.length === 1 ? shortResponse.data[0] : null;
    if (!short?.access_token) throw fail('Instagram did not return an access token. Connect again.');
    const tokens = await messagingJson(`https://graph.instagram.com/access_token?${new URLSearchParams({ grant_type: 'ig_exchange_token',
      client_secret: process.env[p.secret], access_token: short.access_token })}`, {}, fetcher);
    if (!tokens.access_token || !(Number(tokens.expires_in) > 0)) throw fail('Instagram did not grant long-lived access. Connect again.');
    const profile = await graph('instagram', 'me', tokens.access_token, { fields: 'user_id,username' }, fetcher);
    const id = profile.user_id || profile.id;
    if (!identity(id)) throw fail('Instagram did not identify the connected account.');
    // Verify message access before presenting the account as connected.
    await graph('instagram', `${id}/conversations`, tokens.access_token, { platform: 'instagram', limit: '1' }, fetcher);
    return [{ provider_id: String(id), address: profile.username ? `@${profile.username}` : `Instagram ${id}`,
      access_token: tokens.access_token, refresh_token: '', expires_at: Date.now() + Number(tokens.expires_in) * 1000 }];
  }
  const short = await messagingJson(`${graphBase('facebook')}/oauth/access_token?${new URLSearchParams(params)}`, {}, fetcher);
  if (!short.access_token) throw fail('Facebook did not return an access token. Connect again.');
  const long = await messagingJson(`${graphBase('facebook')}/oauth/access_token?${new URLSearchParams({ grant_type: 'fb_exchange_token',
    client_id: process.env[p.client], client_secret: process.env[p.secret], fb_exchange_token: short.access_token })}`, {}, fetcher);
  if (!long.access_token) throw fail('Facebook did not grant long-lived access.');
  const pages = await graph('facebook', 'me/accounts', long.access_token, { fields: 'id,name,access_token,tasks', limit: '100' }, fetcher);
  if (pages.paging?.next) throw fail('More than 100 Pages were authorized. Reconnect and select fewer Pages.');
  const permitted = (pages.data || []).filter(page => identity(page.id) && page.access_token &&
    page.tasks?.some(task => ['MESSAGING', 'MODERATE', 'MANAGE'].includes(task)));
  if (!permitted.length) throw fail('No Facebook Pages with messaging access were selected. Connect again and authorize a Page you manage.');
  if (permitted.length > 10) throw fail('Connect at most 10 Facebook Pages at a time. Select fewer Pages during sign-in.');
  // Validate every selected Page before saving any of them.
  for (const page of permitted) await graph('facebook', `${page.id}/conversations`, page.access_token, { platform: 'messenger', limit: '1' }, fetcher);
  return permitted.map(page => ({ provider_id: String(page.id), address: page.name || `Facebook Page ${page.id}`,
    access_token: page.access_token, refresh_token: '', expires_at: 0 }));
}

export async function refreshInstagram(account, fetcher) {
  if (account.expires_at > Date.now() + 20 * DAY) return null;
  if (!(account.expires_at > Date.now())) throw Object.assign(fail('Instagram access expired. Reconnect this account.'), { code: 'reconnect_required' });
  const tokens = await messagingJson(`https://graph.instagram.com/refresh_access_token?${new URLSearchParams({ grant_type: 'ig_refresh_token', access_token: account.access_token })}`, {}, fetcher);
  if (!tokens.access_token || !(Number(tokens.expires_in) > 0)) throw fail('Instagram did not renew access. Reconnect this account.');
  return { access_token: tokens.access_token, expires_at: Date.now() + Number(tokens.expires_in) * 1000 };
}
const textTime = date => Number.isFinite(new Date(date).getTime()) ? new Date(date).toISOString() : new Date(0).toISOString();
// Meta documents only from/to on Instagram messages, so participants can be missing.
const isOwn = (person, account) => Boolean(person) && (String(person.id) === account.provider_id ||
  (account.provider === 'instagram' && Boolean(person.username) && `@${person.username}`.toLowerCase() === String(account.address || '').toLowerCase()));
const messagePeople = message => [message?.from, ...(message?.to?.data || [])].filter(Boolean);
export function metaConversation(conversation, account) {
  const recent = conversation.messages?.data?.[0];
  const people = conversation.participants?.data?.length ? conversation.participants.data : messagePeople(recent);
  const other = people.find(p => !isOwn(p, account));
  return { id: String(conversation.id), sender: other?.name || other?.username || 'Conversation',
    subject: account.provider === 'instagram' ? 'Instagram conversation' : 'Messenger conversation',
    preview: recent?.message || conversation.snippet || 'Open conversation to read recent messages.',
    date: textTime(conversation.updated_time || recent?.created_time),
    unread: typeof conversation.unread_count === 'number' ? conversation.unread_count > 0 : null,
    channel: account.provider === 'instagram' ? 'Instagram DM' : 'Facebook Messenger',
    url: account.provider === 'instagram' ? 'https://www.instagram.com/direct/inbox/' : 'https://business.facebook.com/latest/inbox/all' };
}
export async function metaList(account, token, fetcher) {
  if (!identity(account.provider_id)) throw fail('Reconnect this messaging account.');
  const load = fields => graph(account.provider, `${account.provider_id}/conversations`, token,
    { platform: account.provider === 'instagram' ? 'instagram' : 'messenger', fields, limit: '20' }, fetcher);
  let data;
  if (account.provider === 'facebook') data = await load('id,updated_time,participants,snippet,unread_count');
  else {
    // Names and previews need expanded fields. If Meta rejects them (code 100), still list the conversations.
    try { data = await load('id,updated_time,participants,messages.limit(1){from,to,message,created_time}'); }
    catch (e) { if (e.providerCode !== 100) throw e; data = await load('id,updated_time'); }
  }
  return (data.data || []).map(c => metaConversation(c, account));
}
export async function metaDetail(account, token, id, fetcher) {
  if (!/^[\w=:-]{1,1024}$/.test(id)) throw fail('Invalid conversation ID.', 400);
  // First verify the conversation includes this connected account, so a Page token
  // can never be used as an arbitrary Graph object reader through this endpoint.
  let participants = [];
  try { participants = (await graph(account.provider, encodeURIComponent(id), token, { fields: 'id,participants' }, fetcher)).participants?.data || []; }
  catch (e) { if (account.provider !== 'instagram' || e.providerCode !== 100) throw e; }
  const missing = () => fail('Conversation not found for this account.', 404);
  if (participants.length ? !participants.some(p => isOwn(p, account)) : account.provider !== 'instagram') throw missing();
  const list = await graph(account.provider, encodeURIComponent(id), token, { fields: 'messages.limit(20){id,created_time}' }, fetcher);
  const messages = [];
  const ids = (list.messages?.data || []).slice(0, 20);
  for (let index = 0; index < ids.length; index += 5) {
    messages.push(...await Promise.all(ids.slice(index, index + 5).map(message => graph(account.provider, encodeURIComponent(message.id), token,
      { fields: 'id,created_time,from,to,message' }, fetcher))));
  }
  // Without participants, every message must itself name the connected account.
  if (!participants.length && !(messages.length && messages.every(m => messagePeople(m).some(p => isOwn(p, account))))) throw missing();
  messages.sort((a, b) => new Date(a.created_time) - new Date(b.created_time));
  return { body: messages.map(m => `${m.from?.name || m.from?.username || (String(m.from?.id) === account.provider_id ? 'You' : 'Contact')}\n${m.message || '[Attachment — open in the original app]'}`).join('\n\n') || 'This conversation has no accessible text messages.' };
}

function twilioAccount(account) {
  const [sid, phone] = account.provider_id.split(':');
  if (!/^AC[\da-fA-F]{32}$/.test(sid) || !/^\+[1-9]\d{6,14}$/.test(phone)) throw fail('Reconnect this SMS account.');
  return { sid, phone };
}
function twilio(account, path, params, fetcher) {
  const { sid } = twilioAccount(account);
  return messagingJson(`https://api.twilio.com/2010-04-01/Accounts/${sid}/${path}.json?${new URLSearchParams(params)}`, {
    headers: { Authorization: `Basic ${Buffer.from(`${account.access_token}:${account.refresh_token}`).toString('base64')}` },
  }, fetcher);
}
export async function connectTwilio(body, fetcher) {
  if (!/^AC[\da-fA-F]{32}$/.test(body?.accountSid || '') || !/^SK[\da-fA-F]{32}$/.test(body?.apiKeySid || '') ||
    typeof body?.apiKeySecret !== 'string' || !/^[\x21-\x7e]{16,256}$/.test(body.apiKeySecret) || !/^\+[1-9]\d{6,14}$/.test(body?.phone || '')) {
    throw fail('Enter a valid Twilio Account SID, API Key SID, secret and phone number in +countrycode format.', 400);
  }
  const account = { provider_id: `${body.accountSid}:${body.phone}`, address: body.phone,
    access_token: body.apiKeySid, refresh_token: body.apiKeySecret, expires_at: 0 };
  try { return await verifyTwilio(account, fetcher); }
  catch (e) {
    if (e.code !== 'reconnect_required') throw e;
    // Nothing is connected yet, so explain the key rather than asking to reconnect. Not a 401: that means a CTRLpanel sign-in.
    throw fail('Twilio did not accept this key. Check the Account SID, key SID and secret, and that the key can read Messages and Phone Numbers.', 400);
  }
}
async function verifyTwilio(account, fetcher) {
  const phone = account.address;
  const data = await twilio(account, 'IncomingPhoneNumbers', { PhoneNumber: phone, PageSize: '1' }, fetcher);
  if (!data.incoming_phone_numbers?.some(number => number.phone_number === phone && number.capabilities?.sms)) throw fail('This number is not an SMS-capable number owned by this Twilio account.', 400);
  await twilio(account, 'Messages', { To: phone, PageSize: '1' }, fetcher);
  return account;
}
export function smsMessage(message, account) {
  const { phone } = twilioAccount(account);
  const incoming = message.to === phone;
  return { id: message.sid, sender: incoming ? message.from : `You → ${message.to}`, subject: incoming ? 'Text message' : 'Sent text message',
    preview: message.body || '[Media message]', date: textTime(message.date_sent || message.date_created), unread: null, channel: 'SMS',
    url: `https://console.twilio.com/us1/monitor/logs/sms/${encodeURIComponent(message.sid)}` };
}
export async function smsList(account, fetcher) {
  const { phone } = twilioAccount(account);
  const [inbound, outbound] = await Promise.all([
    twilio(account, 'Messages', { To: phone, PageSize: '20' }, fetcher), twilio(account, 'Messages', { From: phone, PageSize: '20' }, fetcher),
  ]);
  return [...new Map([...(inbound.messages || []), ...(outbound.messages || [])].filter(m => m.to === phone || m.from === phone)
    .map(m => [m.sid, smsMessage(m, account)])).values()].sort((a, b) => new Date(b.date) - new Date(a.date)).slice(0, 20);
}
export async function smsDetail(account, id, fetcher) {
  if (!/^(SM|MM)[\da-fA-F]{32}$/.test(id)) throw fail('Invalid SMS message ID.', 400);
  const { phone } = twilioAccount(account);
  const message = await twilio(account, `Messages/${id}`, {}, fetcher);
  if (message.to !== phone && message.from !== phone) throw fail('Message not found for this number.', 404);
  return { body: message.body || 'This message contains media. Open it in Twilio to view the attachment.' };
}
