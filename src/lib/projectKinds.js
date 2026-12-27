// ============================================================
// CTRLpanel — what kind of project a row is
// A project is a plain project, a business (CRM, reviews, automations) or a content
// channel made with Content Factory. Import-free so `node --test` can load it.
// ============================================================

export const KINDS = {
  project: { id: 'project', label: 'Project', plural: 'Projects', icon: 'ti-folder', blurb: 'Tasks, notes and a canvas' },
  business: { id: 'business', label: 'Business', plural: 'Businesses', icon: 'ti-building-store', blurb: 'Its own page with the tabs it needs' },
  channel: { id: 'channel', label: 'Channel', plural: 'Channels', icon: 'ti-brand-youtube', blurb: 'A Shorts channel made with Content Factory' },
};
export const KIND_LIST = Object.values(KINDS);
export const isKind = (value) => Object.hasOwn(KINDS, value);

/** A project's kind. A businesses row makes it a business even before the kind column exists. */
export function kindOf(project, businessProjects = new Set()) {
  if (project?.kind === 'channel') return 'channel';
  if (project?.kind === 'business' || businessProjects.has(project?.id)) return 'business';
  return 'project';
}

export function kindCounts(projects, businessProjects) {
  const counts = { all: projects.length, project: 0, business: 0, channel: 0 };
  for (const project of projects) counts[kindOf(project, businessProjects)] += 1;
  return counts;
}

// ---------- icons ----------

const icons = (names) => names.split(' ').map((entry) => {
  const [id, label] = entry.split(':');
  return { id: `ti-${id}`, label: (label || id).replaceAll('-', ' ') };
});
/** Icons to tell projects apart by. Every id exists in the Tabler webfont index.html loads. */
export const PROJECT_ICONS = icons([
  'folder briefcase building-store:store brand-youtube:youtube rocket target flag star flame bolt:lightning trophy diamond',
  'code device-laptop:laptop world:website robot cpu:chip database cloud shield-check:security bulb:idea sparkles wand:magic',
  'palette:art camera video movie microphone:podcast music book news pencil:writing brand-tiktok:tiktok brand-instagram:instagram brand-x:x device-gamepad-2:games ghost skull sword',
  'building:office building-bank:bank building-skyscraper:city building-warehouse:warehouse building-factory-2:factory home tools hammer:construction scissors:barber shirt:clothing coffee pizza:food shopping-cart:shop package gift',
  'car truck:delivery plane:travel barbell:gym apple:nutrition stethoscope:medical paw:pets leaf:garden plant-2:plant droplet:plumbing snowflake:cooling sun:solar moon',
  'coin:money chart-line:growth scale:legal users:team school calendar-event:event mail phone',
].join(' '));
const ICON_IDS = new Set(PROJECT_ICONS.map((icon) => icon.id));
export const isProjectIcon = (value) => ICON_IDS.has(value);

/** The icon to show: the one chosen for this project, else the default for its kind. */
export const iconOf = (project, chosen = project?.icon) => (isProjectIcon(chosen) ? chosen : KINDS[kindOf(project)].icon);

/** What the Projects page lists and creates; businesses have their own page. */
export const PROJECT_KINDS = [KINDS.project, KINDS.channel];

// ---------- channels (Content Factory) ----------

export const CHANNEL_BOARD = 'Channels';
export const CHANNEL_ENGINES = {
  stickman: { label: 'Animated Shorts', template: 'Content Engines\\stickman-video-director-main\\templates\\channel' },
  clipping: { label: 'Clipping', template: 'Content Engines\\Clipping Engine\\templates\\channel' },
};
export const CHANNEL_PLATFORMS = [
  { id: 'youtube', label: 'YouTube', icon: 'ti-brand-youtube' },
  { id: 'tiktok', label: 'TikTok', icon: 'ti-brand-tiktok' },
  { id: 'instagram', label: 'Instagram', icon: 'ti-brand-instagram' },
  { id: 'x', label: 'X', icon: 'ti-brand-x' },
];

/** Content Factory folder slug: lowercase letters and digits only (e.g. "stocktostupid"). */
export function channelSlug(name) {
  return String(name || '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]/g, '').slice(0, 40);
}

export function channelDefaults(fields = {}) {
  const engine = Object.hasOwn(CHANNEL_ENGINES, fields.engine) ? fields.engine : 'stickman';
  const platforms = (Array.isArray(fields.platforms) ? fields.platforms : ['youtube', 'tiktok', 'instagram'])
    .filter((id) => CHANNEL_PLATFORMS.some((p) => p.id === id));
  return {
    slug: channelSlug(fields.slug || fields.name),
    niche: String(fields.niche || '').trim().slice(0, 200),
    engine,
    platforms: platforms.length ? platforms : ['youtube'],
    perDay: Math.min(Math.max(Number(fields.perDay) || 1, 1), 6),
    autopilot: fields.autopilot !== false,
  };
}

/** Setup tasks that mirror Content Factory's Channels\AUTOPILOT.md checklist. */
export function channelSetupTasks(name, channel) {
  const c = channelDefaults({ name, ...channel });
  const tasks = [
    { title: `Create the ${name} folder in Content Factory (Channels\\${c.slug})`, priority: 'High' },
    { title: `Write the brand bible and channel.json for ${name}`, priority: 'High' },
    { title: `Make the ${name} accounts on ${c.platforms.map((id) => CHANNEL_PLATFORMS.find((p) => p.id === id).label).join(', ')}`, priority: 'Medium' },
    { title: `Add ${name} to the Publishing Agent channels list`, priority: 'Medium' },
    { title: `Queue the first 7 topics for ${name}`, priority: 'Medium' },
  ];
  if (c.engine === 'stickman') tasks.splice(2, 0, { title: `Add the ${name} theme, style guide and pose bank`, priority: 'Medium' });
  if (c.autopilot) tasks.push({ title: `Turn on autopilot for ${name} (daily make and post task)`, priority: 'Low' });
  tasks.push({ title: `Connect ${name} in Socials to track views`, priority: 'Low' });
  return tasks;
}

/** A prompt to paste into Claude in the Content Factory folder; it does the setup there. */
export function contentFactoryPrompt(name, channel) {
  const c = channelDefaults({ name, ...channel });
  const engine = CHANNEL_ENGINES[c.engine];
  const platforms = c.platforms.map((id) => CHANNEL_PLATFORMS.find((p) => p.id === id).label).join(', ');
  return [
    `Set up a new Shorts channel in Content Factory.`,
    ``,
    `Name: ${name}`,
    `Slug: ${c.slug}`,
    c.niche ? `Niche: ${c.niche}` : null,
    `Engine: ${engine.label} (copy ${engine.template} to Channels\\${c.slug})`,
    `Platforms: ${platforms}`,
    `Posts per day: ${c.perDay}`,
    ``,
    `Fill in CHANNEL.md, topics.md and channel.json${c.engine === 'stickman' ? ' with the stickman-channel skill' : ''}.`,
    c.autopilot
      ? `Then follow Channels\\AUTOPILOT.md to put it on autopilot: activity.active true with mode "autopilot"${c.engine === 'stickman' ? ', a Remotion theme, STYLE.md and a pose bank' : ''}, an entry in Publishing Agent\\channels.json, 7 queued topics (node "Publishing Agent\\tools\\publisher.mjs" add ${c.slug} "<title>") and a daily scheduled task copied from autopilot-stocktostupid.`
      : `Leave it inactive (activity.active false) until I say to start posting.`,
    `Tell me what is left for me to do, such as creating the social accounts.`,
  ].filter((line) => line !== null).join('\n');
}
