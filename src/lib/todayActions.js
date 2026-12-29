import { isOpenStage } from './business.js';
import { projectForTask } from './links.js';
import { starterCards } from './velvetSetup.js';
import { fieldOf, pageKind, venturePage, withSuggestion } from './ventureContext.js';

// Pure rules for the Today queue: which cards there are, in what order, and what the batch buttons do.
const DAY = 86400000;
const parse = (day) => { const [y, m, d] = String(day).slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d); };
const key = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const PRIORITY = { Urgent: 8, High: 5, Low: -5 };
const join = (...parts) => parts.filter(Boolean).join(' · ');

export const addDays = (day, n) => { const d = parse(day); return key(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)); };

/** "Due today", "2 days late", "Due Jan 3". */
export function dueText(date, day) {
  if (!date) return '';
  const days = Math.round((parse(date) - parse(day)) / DAY);
  if (days === 0) return 'Due today';
  if (days < 0) return days === -1 ? '1 day late' : `${-days} days late`;
  return days === 1 ? 'Due tomorrow' : 'Due ' + parse(date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function todayActions({ deals = [], tasks = [], needs = [], videos = [], documents = [], contacts = [], suggestions = [], pages = [], allTasks = tasks, projects = [], businesses = [], schedule, setup = {}, day, hidden = {}, now = Date.now() }) {
  const projectNames = new Map(projects.map((p) => [p.id, p.name]));
  const businessNames = new Map(businesses.map((b) => [b.id, b.name]));
  const cards = needs.map((n) => ({ ...n, type: n.reviewId ? 'review' : 'business', detail: join(businessNames.get(n.businessId), n.detail) }));
  const represented = new Set(cards.map((c) => c.dealId).filter(Boolean));
  for (const d of deals) {
    if (!isOpenStage(d.stage) || (d.next_step_date && d.next_step_date > day)) continue;
    if (!d.next_step_date && represented.has(d.id)) continue;
    cards.push({ id: 'next:' + d.id + ':' + (d.next_step_date || d.stage), type: 'business', kind: d.next_step_date ? 'followup' : 'plan', deal: d, dealId: d.id, contactId: d.contact_id,
      businessId: d.business_id, icon: 'ti-phone', priority: d.next_step_date ? 92 : 55, late: !!d.next_step_date && d.next_step_date < day,
      title: d.next_step || 'Plan the next step for ' + d.title,
      detail: join(businessNames.get(d.business_id), d.next_step_date ? dueText(d.next_step_date, day) : 'No follow-up scheduled') });
  }
  // A document the customer opened and then left. Drafts nobody opened stay quiet.
  const dealById = new Map(deals.map((d) => [d.id, d]));
  for (const doc of documents) {
    const deal = dealById.get(doc.deal_id);
    if (!deal || !isOpenStage(deal.stage) || !['Proposal', 'Agreement'].includes(doc.kind) || doc.signed_at || !doc.opened_at) continue;
    const waited = Math.floor((now - Date.parse(doc.opened_at)) / DAY);
    if (waited < 2) continue;
    cards.push({ id: 'document:' + doc.id, type: 'business', kind: 'document', dealId: deal.id, contactId: deal.contact_id, businessId: doc.business_id, icon: 'ti-file-text', priority: 78,
      title: `Follow up with ${doc.recipient} on the ${doc.kind.toLowerCase()}`, detail: join(businessNames.get(doc.business_id), `Opened ${waited} days ago, ${doc.kind === 'Agreement' ? 'not signed' : 'no decision yet'}`) });
  }
  for (const task of tasks) {
    // Undated work stays in To-do unless it is marked important, so a long backlog can't bury the day.
    if (task.due_date ? task.due_date > day : !(PRIORITY[task.priority] > 0)) continue;
    const late = !!task.due_date && task.due_date < day;
    cards.push({ id: 'task:' + task.id, type: 'task', kind: late ? 'missed' : 'task', task, title: task.title, icon: 'ti-checkbox', late,
      priority: (late ? 80 : task.due_date ? 70 : 30) + (PRIORITY[task.priority] || 0),
      detail: join(projectNames.get(task.project_id) || projectForTask(task, projects)?.name, task.due_date ? dueText(task.due_date, day) : 'No date yet', PRIORITY[task.priority] > 0 && task.priority) });
  }
  for (const video of videos) {
    const venture = projectNames.get(video.project_id) || 'Studio';
    const due = Date.parse(video.scheduled_at);
    if (video.stage === 'Needs approval') cards.push({ id: 'video:' + video.id, type: 'video', kind: 'approve', video, title: video.title, icon: 'ti-movie', priority: 75,
      detail: join(venture, 'Ready for your approval') });
    else if (video.stage === 'Scheduled' && due < now - 15 * 60000) cards.push({ id: 'late:' + video.id + ':' + video.scheduled_at, type: 'video', kind: 'late', video, title: video.title, icon: 'ti-alert-triangle', priority: 88, late: true,
      detail: join(venture, 'Posting time passed ' + new Date(due).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })) });
  }
  // The schedule file is a snapshot, so an old one is not evidence of anything.
  if (now - Date.parse(schedule?.updated) < 2 * DAY) for (const [id, row] of Object.entries(schedule.byChannel || {})) {
    if (row?.late > 0 && projectNames.has(id)) cards.push({ id: 'schedule:' + id + ':' + schedule.updated, type: 'studio', projectId: id, icon: 'ti-calendar-x', priority: 82, late: true,
      title: `${row.late} late ${row.late === 1 ? 'post' : 'posts'} on ${projectNames.get(id)}`, detail: 'From the last schedule file you read' });
  }
  for (const s of suggestions) {
    const project = projects.find((p) => p.id === s.project_id);
    const field = project && fieldOf(pageKind(project), s.field);
    if (!field) continue;
    const current = venturePage(pages, project.id)?.fields?.[s.field] || '';
    cards.push({ id: 'rule:' + s.id, type: 'rule', kind: 'rule', suggestion: s, venture: project.name, fieldLabel: field.label, current, next: withSuggestion(current, s, String(s.created_at).slice(0, 10)),
      icon: 'ti-bulb', priority: 60, title: s.value, detail: join(project.name, `New rule for ${field.label}`, current && s.field !== 'decisions' && 'Replaces what is there') });
  }
  for (const [step, label] of [[1, 'Connect your calendar'], [2, 'Connect your inbox'], [3, 'Connect your channels']]) {
    if (setup?.['skipped' + step]) cards.push({ id: 'setup:' + step, type: 'setup', step, title: label, detail: 'You skipped this during setup', icon: 'ti-plug-connected', priority: 20 });
  }
  cards.push(...starterCards({ setup, tasks: allTasks, contacts, videos, businesses, projects, pages }));
  return cards.filter((c) => hidden[c.id] !== 'dismissed' && !(Number(hidden[c.id]) > now))
    .sort((a, b) => b.priority - a.priority || a.title.localeCompare(b.title) || a.id.localeCompare(b.id));
}

export function tomorrowMorning(now = new Date()) {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 8).getTime();
}

/** Posting times for a batch: a future time is kept, the rest go out one a day from `start`, per venture. */
export function approvalTimes(videos, start, now = Date.now()) {
  const used = new Map();
  return Object.fromEntries(videos.map((video) => {
    if (Date.parse(video.scheduled_at) > now) return [video.id, new Date(video.scheduled_at).toISOString()];
    const n = used.get(video.project_id) || 0;
    used.set(video.project_id, n + 1);
    const at = new Date(start);
    at.setDate(at.getDate() + n);
    return [video.id, at.toISOString()];
  }));
}

/** The three tasks the morning plan proposes: the most urgent ones without a time yet. */
export const morningPlan = (cards, planned = {}) => cards.filter((c) => c.type === 'task' && !planned[c.task.id]).slice(0, 3).map((c) => c.task);
