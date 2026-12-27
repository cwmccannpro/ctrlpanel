// Read-only mail adapters. Provider tokens never leave the backend.
export const MAIL_PROVIDERS = {
  gmail: { name: 'Gmail', client: 'GOOGLE_CLIENT_ID', secret: 'GOOGLE_CLIENT_SECRET', redirect: 'INBOX_GOOGLE_REDIRECT_URI',
    // Optional mail-only OAuth client, so Gmail's restricted scope stays off the Calendar/Socials client.
    ownClient: 'INBOX_GOOGLE_CLIENT_ID', ownSecret: 'INBOX_GOOGLE_CLIENT_SECRET',
    auth: 'https://accounts.google.com/o/oauth2/v2/auth', token: 'https://oauth2.googleapis.com/token',
    scope: 'https://www.googleapis.com/auth/gmail.readonly' },
  outlook: { name: 'Outlook / Microsoft 365', client: 'MICROSOFT_CLIENT_ID', secret: 'MICROSOFT_CLIENT_SECRET', redirect: 'INBOX_MICROSOFT_REDIRECT_URI',
    auth: 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize', token: 'https://login.microsoftonline.com/common/oauth2/v2.0/token',
    scope: 'offline_access User.Read Mail.Read' },
};
// The dedicated client wins only when both halves are set; never mix two clients.
export function providerClient(p) {
  const own = p.ownClient && process.env[p.ownClient] && process.env[p.ownSecret];
  return own ? { id: process.env[p.ownClient], secret: process.env[p.ownSecret] } : { id: process.env[p.client], secret: process.env[p.secret] };
}
export async function providerJson(url, token, options = {}, fetcher = fetch) {
  // Workers reject redirect: 'error'. 'manual' never follows either, and a 3xx fails the ok check.
  const res = await fetcher(url, { ...options, redirect: 'manual', signal: AbortSignal.timeout(15000),
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...options.headers } });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    const reconnect = res.status === 401 || body.error === 'invalid_grant' || body.error === 'insufficient_scope' ||
      ['InvalidAuthenticationToken', 'ErrorAccessDenied'].includes(body.error?.code) ||
      body.error?.errors?.some(error => error.reason === 'insufficientPermissions');
    throw Object.assign(new Error(reconnect ? 'Sign in again to restore this connection.' : 'This account could not refresh right now. Try again shortly.'),
      { status: 502, code: reconnect ? 'reconnect_required' : 'provider_unavailable' });
  }
  return res.json();
}
const header = (message, name) => message.payload?.headers?.find(h => h.name.toLowerCase() === name.toLowerCase())?.value || '';
export function gmailMessage(message) {
  return { id: message.id, sender: header(message, 'From'), subject: header(message, 'Subject') || '(No subject)',
    preview: message.snippet || '', date: new Date(Number(message.internalDate) || 0).toISOString(),
    unread: (message.labelIds || []).includes('UNREAD'), url: `https://mail.google.com/mail/u/?authuser=__ACCOUNT__#inbox/${encodeURIComponent(message.id)}` };
}
export function outlookMessage(message) {
  const from = message.from?.emailAddress;
  return { id: message.id, sender: from?.name ? `${from.name} <${from.address || ''}>` : from?.address || 'Unknown sender',
    subject: message.subject || '(No subject)', preview: message.bodyPreview || '', date: message.receivedDateTime,
    unread: !message.isRead, url: /^https:\/\/(outlook\.live\.com|outlook\.office\.com|outlook\.office365\.com)\//.test(message.webLink || '') ? message.webLink : '' };
}
export function gmailText(payload) {
  if (payload?.mimeType === 'text/plain' && payload.body?.data) return Buffer.from(payload.body.data, 'base64url').toString('utf8');
  return (payload?.parts || []).map(gmailText).filter(Boolean).join('\n\n');
}
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', zwnj: '', zwj: '', shy: '', copy: '©', reg: '®', trade: '™', hellip: '…', mdash: '—', ndash: '–', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', bull: '•', middot: '·' };
// Readable text from an HTML-only email. The result is displayed as plain text, never as markup.
export function htmlText(html) {
  return String(html || '').slice(0, 500000)
    .replace(/<!--[\s\S]*?-->/g, '').replace(/<(head|style|script|title)\b[\s\S]*?<\/\1\s*>/gi, '')
    .replace(/\s+/g, ' ')
    .replace(/<li\b[^>]*>/gi, '\n• ').replace(/<br\b[^>]*>|<\/(div|tr|li|ul|ol|table)\s*>/gi, '\n').replace(/<\/(p|h[1-6]|blockquote)\s*>/gi, '\n\n')
    .replace(/<\/t[dh]\s*>/gi, ' ').replace(/<[^>]*>/g, '')
    .replace(/&(?:#(\d{1,7})|#x([\da-f]{1,6})|([a-z]+));/gi, (match, dec, hex, name) => {
      if (name) return ENTITIES[name.toLowerCase()] ?? match;
      const code = dec ? Number(dec) : parseInt(hex, 16);
      return code > 0 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff) ? String.fromCodePoint(code) : '';
    })
    .replace(/[\u200b-\u200d\u034f\u00ad\ufeff]/g, '').replace(/[^\S\n]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}
export function gmailHtml(payload) {
  if (payload?.mimeType === 'text/html' && payload.body?.data) return htmlText(Buffer.from(payload.body.data, 'base64url').toString('utf8'));
  return (payload?.parts || []).map(gmailHtml).filter(Boolean).join('\n\n');
}
export async function mailIdentity(provider, token, fetcher) {
  if (provider === 'gmail') {
    const profile = await providerJson('https://gmail.googleapis.com/gmail/v1/users/me/profile', token, {}, fetcher);
    return { provider_id: profile.emailAddress, address: profile.emailAddress };
  }
  const profile = await providerJson('https://graph.microsoft.com/v1.0/me?$select=id,mail,userPrincipalName', token, {}, fetcher);
  return { provider_id: profile.id, address: profile.mail || profile.userPrincipalName };
}
export async function mailList(account, token, fetcher) {
  if (account.provider === 'gmail') {
    const list = await providerJson('https://gmail.googleapis.com/gmail/v1/users/me/messages?labelIds=INBOX&maxResults=20', token, {}, fetcher);
    // Bounded batches avoid flooding the provider and the Worker's subrequest budget.
    const messages = [];
    for (let i = 0; i < (list.messages || []).length; i += 5) {
      messages.push(...await Promise.all(list.messages.slice(i, i + 5).map(async ({ id }) => gmailMessage(await providerJson(
        `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(id)}?format=metadata&metadataHeaders=From&metadataHeaders=Subject`, token, {}, fetcher)))));
    }
    return messages.map(m => ({ ...m, url: m.url.replace('__ACCOUNT__', encodeURIComponent(account.address)) }));
  }
  const list = await providerJson('https://graph.microsoft.com/v1.0/me/mailFolders/inbox/messages?$top=20&$orderby=receivedDateTime%20desc&$select=id,subject,from,bodyPreview,receivedDateTime,isRead,webLink', token, {}, fetcher);
  return (list.value || []).map(outlookMessage);
}
export async function mailDetail(account, token, id, fetcher) {
  if (account.provider === 'gmail') {
    const message = await providerJson(`https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(id)}?format=full`, token, {}, fetcher);
    return { body: gmailText(message.payload).trim() || gmailHtml(message.payload) || message.snippet || 'Open this message in Gmail to view its formatted content.' };
  }
  const message = await providerJson(`https://graph.microsoft.com/v1.0/me/messages/${encodeURIComponent(id)}?$select=body`, token,
    { headers: { Prefer: 'outlook.body-content-type="text"' } }, fetcher);
  return { body: message.body?.contentType?.toLowerCase() === 'text' ? message.body.content : 'Open this message in Outlook to view its formatted content.' };
}
