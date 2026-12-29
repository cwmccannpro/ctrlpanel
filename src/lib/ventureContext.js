// What the app and an AI know about you and each venture. One page per venture, one about you,
// and shared rules for all ventures or all channels. The browser's preview and the server's reply
// to Claude or Codex both come from contextText(), so the preview is exactly what gets read.
// Import-light and pure so `node --test` and the Worker can load it.
import { CHANNEL_PLATFORMS } from './projectKinds.js';

export const MAX_FIELD = 6000;
const field = (id, label, hint) => ({ id, label, hint });
const RULES = 'Things to always do, and things to never do';

export const PAGE_FIELDS = {
  you: [
    field('about', 'About you', 'What you do and what you are good at'),
    field('goals', 'Goals', 'What you are working towards this year'),
    field('hours', 'Working hours', 'When you work, and when you should be left alone'),
    field('style', 'How you like things written', 'Plain, short, friendly? Words you never use?'),
  ],
  all: [field('rules', 'Rules for every venture', RULES)],
  channels: [
    field('rules', 'Rules for every channel', RULES),
    field('topics', 'Topics', 'What is off limits on every channel'),
    field('voice', 'Voice and hooks', 'How videos talk, and how they open'),
    field('look', 'Look', 'Captions, fonts and pacing'),
    field('formats', 'Formats', 'Video types and lengths'),
  ],
  channel: [
    field('audience', 'Audience and promise', 'Who watches, and what they get every time'),
    field('topics', 'Topics', 'What to cover, and what is off limits'),
    field('voice', 'Voice and hooks', 'How it talks, and how a video opens'),
    field('look', 'Look', 'Colors, characters, fonts and pacing'),
    field('formats', 'Formats', 'Video types and lengths'),
    field('schedule', 'Platforms and schedule', 'Where it posts, and how often'),
    field('decisions', 'Decisions', 'Lessons worth keeping, with the date'),
  ],
  business: [
    field('sells', 'What it sells', 'Services or products, in a sentence or two'),
    field('customers', 'Customers', 'Who buys, where they are, and what bothers them'),
    field('offer', 'Offer', 'What they get, and why they pick you'),
    field('prices', 'Prices and terms', 'Packages, deposits and when you get paid'),
    field('voice', 'Voice', 'How it sounds in emails, posts and calls'),
    field('goals', 'Goals', 'What a good month looks like'),
    field('decisions', 'Decisions', 'Lessons worth keeping, with the date'),
  ],
  project: [
    field('purpose', 'What it is for', 'Why you are doing it and who it helps'),
    field('goals', 'Goal', 'What finished looks like'),
    field('limits', 'Limits', 'Budget, deadlines and what to leave alone'),
    field('decisions', 'Decisions', 'What you settled, with the date'),
  ],
};
export const SHARED_PAGES = { you: 'You', all: 'All ventures', channels: 'All channels' };
export const pageKind = (project) => (['business', 'channel'].includes(project?.kind) ? project.kind : 'project');
export const pageFields = (page) => PAGE_FIELDS[page] || [];
export const fieldOf = (page, id) => pageFields(page).find((f) => f.id === id);
const clean = (value) => (typeof value === 'string' ? value.trim() : '');

export const sharedPage = (pages, scope) => pages.find((p) => p.scope === scope && !p.project_id);
export const venturePage = (pages, projectId) => pages.find((p) => p.project_id === projectId);

/** Values already saved elsewhere in the app. Read live, so they are never copied and never go stale. */
export function knownFields(project) {
  const kind = pageKind(project);
  const description = clean(project?.description);
  const goal = clean(project?.goal);
  if (kind === 'business') return { sells: description, goals: goal };
  if (kind === 'project') return { purpose: description, goals: goal };
  const channel = project.channel || {};
  const places = CHANNEL_PLATFORMS.filter((p) => channel.platforms?.includes(p.id)).map((p) => p.label).join(', ');
  // Quick add fills in the usual platforms. That is a starting point, not something you told us.
  return { audience: description, topics: clean(channel.niche), schedule: places && !channel.guessed ? `${places}. ${channel.perDay || 1} a day.` : '' };
}

/** Every field of a venture with the value in use and where it came from: own, settings, shared or blank. */
export function ventureFields(project, pages = []) {
  const kind = pageKind(project);
  const own = venturePage(pages, project.id)?.fields || {};
  const shared = kind === 'channel' ? sharedPage(pages, 'channels')?.fields || {} : {};
  const known = knownFields(project);
  return pageFields(kind).map((f) => {
    const [source, value] = [['own', clean(own[f.id])], ['settings', clean(known[f.id])], ['shared', clean(shared[f.id])]].find(([, text]) => text) || ['', ''];
    return { ...f, value, source, own: clean(own[f.id]), shared: clean(shared[f.id]) };
  });
}

/** Exactly what an AI job reads for one venture: you, the shared rules and that venture. Never another one. */
export function contextText({ pages = [], project = null, name = '' }) {
  const parts = [];
  const section = (title, rows) => { const filled = rows.filter((r) => clean(r.value)); if (filled.length) parts.push(`# ${title}\n\n${filled.map((r) => `## ${r.label}\n${clean(r.value)}`).join('\n\n')}`); };
  const shared = (scope) => pageFields(scope).map((f) => ({ ...f, value: sharedPage(pages, scope)?.fields?.[f.id] }));
  section(clean(name) ? `You: ${clean(name)}` : 'You', shared('you'));
  section('Rules for every venture', shared('all').map((r) => ({ ...r, label: 'Rules' })));
  if (project) {
    const kind = pageKind(project);
    // A channel's own field replaces the shared one, so only the general rules are listed separately.
    if (kind === 'channel') section('Rules for every channel', shared('channels').filter((r) => r.id === 'rules').map((r) => ({ ...r, label: 'Rules' })));
    section(`${kind[0].toUpperCase() + kind.slice(1)}: ${clean(project.name)}`, ventureFields(project, pages));
  } else section('Rules for every channel', shared('channels'));
  return parts.join('\n\n');
}

/** Decisions pile up with their date. Every other field is replaced. */
export function withSuggestion(current, suggestion, day) {
  if (suggestion.field !== 'decisions') return clean(suggestion.value);
  return [clean(current), `${day}: ${clean(suggestion.value)}`].filter(Boolean).join('\n');
}

/** Copy another venture's own answers into the blanks here. Decisions and schedule belong to the venture. */
export function copyChanges(from = {}, to = {}, kind = 'channel') {
  return Object.fromEntries(pageFields(kind).filter((f) => !['decisions', 'schedule'].includes(f.id) && clean(from[f.id]) && !clean(to[f.id]))
    .map((f) => [f.id, { from: to[f.id] || '', to: clean(from[f.id]) }]));
}

/** Find the one venture someone means: its id, its Content Factory folder, or its exact name. */
export function findVenture(projects = [], wanted = '') {
  const text = clean(wanted).toLowerCase();
  if (!text) return { matches: [] };
  const byId = projects.filter((p) => p.id === text);
  const matches = byId.length ? byId : projects.filter((p) => clean(p.name).toLowerCase() === text || clean(p.channel?.slug).toLowerCase() === text);
  return { project: matches.length === 1 ? matches[0] : null, matches };
}
