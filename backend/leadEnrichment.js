import { publicWebsite } from '../src/lib/websiteResearch.js';

const problem = (message, status) => Object.assign(new Error(message), { status });

export async function enrichDomain(website, userId, fetcher = fetch, env = process.env) {
  const source = publicWebsite(website);
  if (!source) throw problem('Choose a public company website.', 400);
  const allowed = (env.ENRICHMENT_USER_IDS || '').split(',').map(id => id.trim());
  if (!env.HUNTER_API_KEY || !allowed.includes(userId))
    throw problem('Company directory access is unavailable for this account. Website research is available.', 503);
  const domain = new URL(source).hostname.replace(/^www\./, '');
  const url = new URL('https://api.hunter.io/v2/domain-search');
  url.searchParams.set('domain', domain);
  url.searchParams.set('limit', '10');
  const response = await fetcher(url, { headers: { 'X-API-KEY': env.HUNTER_API_KEY },
    redirect: 'manual', signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw problem(response.status === 429 ? 'Directory limit reached. Try again later.' : 'Company directory lookup failed.', response.status === 429 ? 429 : 502);
  const { data } = await response.json();
  if (!Array.isArray(data?.emails)) throw problem('Company directory returned an incomplete result.', 502);
  const contacts = data.emails.filter(row => typeof row.value === 'string' &&
    row.value.toLowerCase().endsWith('@' + domain) && /^[^\s@]+@[^\s@]+$/.test(row.value)).slice(0, 10).map(row => ({
    email: row.value.toLowerCase(), name: [row.first_name, row.last_name].filter(Boolean).join(' '),
    position: row.position || '', department: row.department || '',
    verification: row.verification?.status || 'unknown', verifiedAt: row.verification?.date || null,
    sources: (row.sources || []).map(item => publicWebsite(item.uri)).filter(Boolean).slice(0, 3),
  }));
  return { organization: data.organization || domain, contacts, checked: new Date().toISOString() };
}
