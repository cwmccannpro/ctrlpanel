import { businessStats, money } from './business.js';
import { kindOf } from './projectKinds.js';
import { signalOf, sortProjects, statusOf } from './projectsOverview.js';
import { dueText } from './todayActions.js';

/** One line per venture: what is next and the few figures that matter for its kind. Pure. */
export function ventureRows({ projects = [], signals = {}, business = {}, videos = [], pinned = [], day }) {
  const byProject = new Map((business.businesses || []).map((b) => [b.project_id, b]));
  return sortProjects(projects, 'attention', signals, pinned).map((project) => {
    const signal = signalOf(signals, project.id);
    const kind = kindOf(project);
    const mine = videos.filter((v) => v.project_id === project.id);
    const owner = byProject.get(project.id);
    const stats = owner && businessStats(business, { businessId: owner.id });
    const approve = mine.filter((v) => v.stage === 'Needs approval').length;
    const upcoming = mine.filter((v) => v.stage === 'Scheduled' && v.scheduled_at && Date.parse(v.scheduled_at) > Date.now()).sort((a, b) => a.scheduled_at.localeCompare(b.scheduled_at))[0];
    const next = signal.nextTask ? `${signal.nextTask.title} · ${dueText(signal.nextTask.due_date, day)}`
      : upcoming ? `Next post ${new Date(upcoming.scheduled_at).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}`
        : signal.open ? `${signal.open} open ${signal.open === 1 ? 'task' : 'tasks'}, none dated` : 'Nothing planned';
    const figures = [
      signal.overdue > 0 && { label: 'late', value: signal.overdue, tone: 'late' },
      approve > 0 && { label: 'to approve', value: approve, tone: 'warn' },
      signal.open > 0 && { label: 'open', value: signal.open },
      stats?.open > 0 && { label: stats.pipeline ? 'in pipeline' : stats.open === 1 ? 'deal' : 'deals', value: stats.pipeline ? money(stats.pipeline) : stats.open },
      stats?.rating && { label: 'rating', value: stats.rating },
    ].filter(Boolean);
    return { project, kind, status: statusOf(project), next, figures };
  });
}
