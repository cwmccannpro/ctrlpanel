import { channelAccountIds } from './channelAccounts.js';
import { httpsLink } from './studio.js';
import { CHANNEL_PLATFORMS, channelDefaults } from './projectKinds.js';

const DAY = 86400000;

/** One row per channel: where it posts, what goes out next, and what is waiting on you. Pure. */
export function channelGrid({ projects = [], accounts = [], videos = [], schedule = {}, now = Date.now() }) {
  // The schedule file is a snapshot. After two days it no longer says anything about now.
  const fresh = now - Date.parse(schedule?.updated) < 2 * DAY;
  return projects.filter((p) => p.kind === 'channel' && p.status !== 'Complete').map((project) => {
    const mine = videos.filter((v) => v.project_id === project.id);
    const file = (fresh && schedule.byChannel?.[project.id]) || {};
    const uses = channelDefaults(project.channel || {}).platforms;
    const planned = mine.filter((v) => v.stage === 'Scheduled' && Date.parse(v.scheduled_at) > now).sort((a, b) => a.scheduled_at.localeCompare(b.scheduled_at))[0];
    const posted = mine.filter((v) => v.stage === 'Posted' && httpsLink(v.post_url)).sort((a, b) => String(b.scheduled_at || b.created_at).localeCompare(String(a.scheduled_at || a.created_at)))[0];
    const [y, m, d] = String(file.next?.date || '').split('-').map(Number);
    const next = [planned && { title: planned.title, at: Date.parse(planned.scheduled_at) }, d && { title: file.next.title, at: +new Date(y, m - 1, d), time: file.next.time }].filter(Boolean).sort((a, b) => a.at - b.at)[0] || null;
    return {
      project, next, late: mine.filter((v) => v.stage === 'Scheduled' && Date.parse(v.scheduled_at) < now - 15 * 60000).length + (file.late || 0),
      approve: mine.filter((v) => v.stage === 'Needs approval'),
      last: posted ? { title: posted.title, url: httpsLink(posted.post_url) } : null,
      platforms: CHANNEL_PLATFORMS.map((platform) => ({
        ...platform, used: uses.includes(platform.id), lastUrl: httpsLink(file.last?.posts?.[platform.id]?.link),
        accounts: accounts.filter((a) => a.platform === platform.id && channelAccountIds(project, platform.id).includes(a.id)),
      })),
    };
  });
}
