// Business workspaces: browser data layer. Reads and writes go through the RLS-scoped client;
// anything that sends, fires automations or talks to Google goes through /api/business.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase, updateTodoColumns } from './supabase.js';
import { authApi } from './api.js';
import { notifyDataChanged } from './useData.js';
import { BUSINESS_OUTBOUND_ENABLED, hasOutboundSteps, DEFAULT_FORM_FIELDS, DEFAULT_STAGES, WON, newFormSlug, setupTasks, starterAutomations } from './business.js';
import { doneColumn } from './commandPalette.js';
import { CHANNEL_BOARD, channelSetupTasks } from './projectKinds.js';
import { NEW_BUSINESS_TABS, hasTab, normalizeTabs, tabsOf } from './businessTabs.js';

export const CLIENT_BOARD = 'Clients';
export const OWN_BOARD_COLUMNS = ['To do', 'In progress', 'Done'];
const DEFAULT_COLUMNS = ['Backlog', 'In Progress', 'Review', 'Done'];
const CHILD_TABLES = ['business_contacts', 'business_deals', 'business_activities', 'business_reviews', 'business_review_requests', 'business_messages', 'business_automations', 'business_forms'];
const LIMITS = { business_activities: 400, business_messages: 200, business_review_requests: 300 };
const ORDER = { business_activities: 'at', business_messages: 'created_at', business_review_requests: 'created_at' };

export const SETUP_NEEDED = 'Business tools need a one-time database update (migrations/20261221-business-workspaces.sql).';
// PostgREST answers PGRST205 (or Postgres 42P01) while the business tables don't exist yet.
export const missingTable = (error) => ['PGRST205', '42P01'].includes(error?.code) || /could not find the table|does not exist/i.test(error?.message || '');
const must = ({ data, error }, message) => {
  if (error) throw new Error(missingTable(error) ? SETUP_NEEDED : message || error.message);
  return data;
};
const columnsOf = (board) => (Array.isArray(board?.columns) && board.columns.length ? board.columns : DEFAULT_COLUMNS);

/**
 * The list a business's (or channel's) tasks land in: the project's linked column, or a new
 * column named after it on a shared board (Clients for businesses, Channels for channels).
 */
export async function ensureTaskList(project, name, boards, boardName = CLIENT_BOARD) {
  if (project.todo_board_id && project.todo_column_name) return { board_id: project.todo_board_id, column_name: project.todo_column_name };
  let board = boards.find((b) => b.name === boardName && !String(b.id).startsWith('tmp-'));
  if (!board) {
    board = must(await supabase.from('boards').insert({ name: boardName, columns: ['Done'] }).select().single(), `Could not create the ${boardName} task board.`);
    notifyDataChanged('boards');
  }
  const fresh = must(await supabase.from('boards').select('id,columns').eq('id', board.id).single());
  const current = columnsOf(fresh);
  let column = name.slice(0, 60);
  for (let n = 2; current.includes(column) && n < 50; n += 1) column = `${name.slice(0, 55)} ${n}`;
  const done = doneColumn({ columns: current });
  const at = current.indexOf(done);
  const next = at >= 0 && /^done$/i.test(done) ? [...current.slice(0, at), column, ...current.slice(at)] : [...current, column];
  await updateTodoColumns(board.id, current, next);
  notifyDataChanged('boards');
  must(await supabase.from('projects').update({ todo_board_id: board.id, todo_column_name: column }).eq('id', project.id).select('id'), 'Could not link the task list.');
  notifyDataChanged('projects');
  return { board_id: board.id, column_name: column };
}

/** A business's own board: To do, In progress, Done. New tasks land in the first column. */
async function createOwnBoard(project, name) {
  const board = must(await supabase.from('boards').insert({ name: name.slice(0, 60), project_id: project.id, columns: OWN_BOARD_COLUMNS }).select().single(), 'Could not create the task board.');
  must(await supabase.from('projects').update({ todo_board_id: board.id, todo_column_name: OWN_BOARD_COLUMNS[0] }).eq('id', project.id).select('id'), 'Could not link the task board.');
  notifyDataChanged('boards');
  notifyDataChanged('projects');
  return { board_id: board.id, column_name: OWN_BOARD_COLUMNS[0] };
}

/** Moves a business from a column on a shared board to a board of its own, with that column's tasks (`moveTasks` off when another project uses the column too). */
export async function giveOwnBoard(project, name, { moveTasks = true } = {}) {
  const from = moveTasks && project.todo_board_id && project.todo_column_name ? { board_id: project.todo_board_id, column_name: project.todo_column_name } : null;
  const list = await createOwnBoard(project, name);
  if (from) {
    must(await supabase.from('tasks').update(list).eq('board_id', from.board_id).eq('column_name', from.column_name).select('id'), 'The board is ready, but its tasks could not be moved. They are still in the old list.');
    notifyDataChanged('tasks');
  }
  return list;
}

/** What a tab needs before it is useful. Runs once per tab: anything already there is left alone. */
async function prepareTabs(business, project, ids, { boards = [] } = {}) {
  const label = business.name;
  const linked = project.todo_board_id && project.todo_column_name;
  const list = ids.includes('tasks') && !linked ? await createOwnBoard(project, label) : await ensureTaskList(project, label, boards);
  const isEmpty = async (table) => !must(await supabase.from(table).select('id').eq('business_id', business.id).limit(1)).length;
  if (ids.includes('crm') && await isEmpty('business_forms')) {
    must(await supabase.from('business_forms').insert({ business_id: business.id, slug: newFormSlug(label), name: 'Contact us', fields: DEFAULT_FORM_FIELDS, thank_you: 'Thanks! We will be in touch shortly.' }), 'Could not create the lead form.');
  }
  if (ids.includes('automations') && await isEmpty('business_automations')) {
    const templates = starterAutomations().map(a => ({
      ...a, business_id: business.id, enabled: a.enabled && (BUSINESS_OUTBOUND_ENABLED || !hasOutboundSteps(a)),
    }));
    must(await supabase.from('business_automations').insert(templates), 'Could not add the starter automations.');
  }
  return list;
}

/**
 * Makes a project a business: the businesses row with its tabs, then only what those tabs need
 * (a task board, a lead form, starter automations, setup tasks). Returns the business row.
 */
export async function createBusiness(project, { name, kind = 'client', email, phone, tabs, boards = [], addSetupTasks = true } = {}) {
  if (!supabase) throw new Error('Supabase is not configured.');
  const label = String(name || project.name || '').trim().slice(0, 120);
  if (!label) throw new Error('Name the business first.');
  const chosen = normalizeTabs(tabs, NEW_BUSINESS_TABS);
  const ids = chosen.map((tab) => tab.id);
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/New_York';
  const business = must(await supabase.from('businesses').insert({
    project_id: project.id, name: label, kind, timezone, email: email?.trim() || null, phone: phone?.trim() || null,
    settings: { stages: DEFAULT_STAGES, tabs: chosen },
  }).select().single(), 'Could not create the business.');
  try {
    if (project.kind !== 'business') must(await supabase.from('projects').update({ kind: 'business' }).eq('id', project.id).select('id'), 'Could not turn the project into a business.');
    const list = await prepareTabs(business, project, ids, { boards });
    const tasks = addSetupTasks ? setupTasks(label, ids) : [];
    if (tasks.length) {
      must(await supabase.from('tasks').insert(tasks.map((t) => ({ ...t, ...list, project_id: project.id, labels: ['business', 'setup'] }))), 'Could not add the setup tasks.');
      notifyDataChanged('tasks');
    }
  } catch (error) {
    throw new Error(`${label} was created, but part of its setup failed: ${error.message}`);
  } finally {
    notifyDataChanged('projects');
    notifyDataChanged('businesses');
  }
  return business;
}

/** Saves a business's tabs and sets up any that were just added. Removed tabs keep their data. */
export async function saveBusinessTabs(business, project, tabs, { boards = [] } = {}) {
  const next = normalizeTabs(tabs);
  const before = tabsOf(business);
  // Read settings fresh so a change made in another window (stages, say) isn't overwritten.
  const { settings } = must(await supabase.from('businesses').select('settings').eq('id', business.id).single(), 'Could not load this business.');
  must(await supabase.from('businesses').update({ settings: { ...(settings || {}), tabs: next } }).eq('id', business.id).select('id').single(), 'Could not save the tabs.');
  const added = next.map((tab) => tab.id).filter((id) => !hasTab(before, id));
  try {
    if (added.some((id) => ['crm', 'tasks', 'automations'].includes(id))) await prepareTabs(business, project, added, { boards });
  } finally {
    notifyDataChanged('businesses');
  }
}

/** A new channel's Content Factory setup tasks, on its list (a Channels board column when none is linked). */
export async function createChannel(project, { boards = [] } = {}) {
  if (!supabase) throw new Error('Supabase is not configured.');
  const list = await ensureTaskList(project, project.name, boards, CHANNEL_BOARD);
  must(await supabase.from('tasks').insert(channelSetupTasks(project.name, project.channel).map((t) => ({
    ...t, ...list, project_id: project.id, labels: ['channel', 'setup'],
  }))), 'Channel created, but its setup tasks could not be added.');
  notifyDataChanged('tasks');
  return list;
}

/**
 * Deletes projects, channels or businesses with everything in them. Notes stay, and so do tasks unless
 * `boards` lists their own task boards to delete too (a shared board is never passed here; see ownBoard).
 */
export async function deleteProjects(projects, boards = []) {
  must(await supabase.from('projects').delete().in('id', projects.map((p) => p.id)).select('id'), 'Could not delete. Nothing was changed.');
  const tables = ['projects', 'businesses', 'knowledge_notes'];
  try {
    if (boards.length) {
      tables.push('boards', 'tasks');
      must(await supabase.from('boards').delete().in('id', boards.map((b) => b.id)).select('id'), 'Deleted, but the task boards could not be removed. They are still in To Do.');
    }
  } finally { tables.forEach(notifyDataChanged); }
}

/** Removes the business layer (contacts, deals, reviews…) but keeps the project and its tasks. */
export async function removeBusiness(business) {
  must(await supabase.from('businesses').delete().eq('id', business.id), 'Could not turn off business tools.');
  await supabase.from('projects').update({ kind: 'project' }).eq('id', business.project_id).eq('kind', 'business');
  notifyDataChanged('businesses');
  notifyDataChanged('projects');
}

/**
 * Loads one business (or every business when id is null) with its child rows.
 * Returns { loading, error, businesses, business, contacts, deals, …, reload, set }.
 */
export function useBusinessData({ projectId = null, businessId = null } = {}) {
  const [state, setState] = useState({ loading: true, error: '', businesses: [] });
  const load = useCallback(async () => {
    if (!supabase) { setState({ loading: false, error: 'Supabase is not configured.', businesses: [] }); return; }
    try {
      let query = supabase.from('businesses').select('*').order('created_at', { ascending: true });
      if (projectId) query = query.eq('project_id', projectId);
      if (businessId) query = query.eq('id', businessId);
      const businesses = must(await query, 'Could not load businesses.');
      const ids = businesses.map((b) => b.id);
      const children = {};
      if (ids.length) {
        await Promise.all(CHILD_TABLES.map(async (table) => {
          let q = supabase.from(table).select('*').in('business_id', ids).order(ORDER[table] || 'created_at', { ascending: false });
          if (LIMITS[table]) q = q.limit(LIMITS[table] * Math.min(ids.length, 5));
          children[table] = must(await q, `Could not load ${table.replace('business_', '')}.`);
        }));
      }
      setState({
        loading: false, error: '', businesses,
        contacts: children.business_contacts || [], deals: children.business_deals || [], activities: children.business_activities || [],
        reviews: children.business_reviews || [], requests: children.business_review_requests || [], messages: children.business_messages || [],
        automations: children.business_automations || [], forms: children.business_forms || [],
      });
    } catch (error) {
      setState((s) => ({ ...s, loading: false, error: error.message }));
    }
  }, [projectId, businessId]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    const onChanged = (e) => (e.detail?.table === 'businesses' || String(e.detail?.table || '').startsWith('business_')) && load();
    window.addEventListener('ctrlpanel:data-changed', onChanged);
    return () => window.removeEventListener('ctrlpanel:data-changed', onChanged);
  }, [load]);

  return useMemo(() => ({
    contacts: [], deals: [], activities: [], reviews: [], requests: [], messages: [], automations: [], forms: [],
    ...state, business: state.businesses?.[0] || null, reload: load,
  }), [state, load]);
}

/* ---------------- writes ---------------- */

export async function saveRow(table, id, patch) {
  const data = must(await supabase.from(table).update(patch).eq('id', id).select().single());
  return data;
}

export async function removeRow(table, id) {
  must(await supabase.from(table).delete().eq('id', id));
}

/** A new, paused automation with one task step, ready to edit. */
export async function addAutomation(business) {
  return must(await supabase.from('business_automations').insert({
    business_id: business.id, name: 'New automation', enabled: false, trigger: { type: 'form_submitted' },
    steps: [{ type: 'create_task', title: 'Follow up with {{contact.name}}', priority: 'Medium', dueInDays: 0 }],
  }).select().single(), 'Could not add the automation.');
}

export async function addContact(business, { name, email, phone, source = 'Manual', notes }) {
  const contact = must(await supabase.from('business_contacts').insert({
    business_id: business.id, name: String(name || '').trim(), email: email?.trim().toLowerCase() || null, phone: phone?.trim() || null, source, notes: notes || null,
  }).select().single(), 'Could not add the contact.');
  await businessApi.event(business.id, 'contact_created', { contactId: contact.id }).catch(() => null);
  return contact;
}

export async function addDeal(business, { contact, title, value = 0, stage, source = 'Manual' }) {
  const deal = must(await supabase.from('business_deals').insert({
    business_id: business.id, contact_id: contact?.id || null, title: String(title || contact?.name || 'New deal').trim().slice(0, 120),
    value: Number(value) || 0, stage: stage || (business.settings?.stages || DEFAULT_STAGES)[0], source,
  }).select().single(), 'Could not add the deal.');
  return deal;
}

/** Moves a deal and lets automations react (Won also fires deal_won on the server). */
export async function moveDeal(business, deal, stage) {
  const now = new Date().toISOString();
  const saved = must(await supabase.from('business_deals').update({
    stage, stage_changed_at: now, ...(stage === WON ? { won_at: now } : {}),
  }).eq('id', deal.id).select().single(), 'Could not move the deal.');
  await supabase.from('business_activities').insert({ business_id: business.id, contact_id: deal.contact_id, deal_id: deal.id, kind: 'stage', summary: `Moved to ${stage}` });
  await businessApi.event(business.id, 'deal_stage_changed', { dealId: deal.id }).catch(() => null);
  return saved;
}

export async function addNote(business, { contactId, dealId, body }) {
  return must(await supabase.from('business_activities').insert({
    business_id: business.id, contact_id: contactId || null, deal_id: dealId || null, kind: 'note', summary: 'Note', body,
  }).select().single(), 'Could not save the note.');
}

/** A task in the business's project list, linked back to the contact/deal in its description. */
export async function addBusinessTask(business, project, { title, contact, deal, dueDate, priority = 'Medium' }) {
  const description = [
    contact && `Contact: ${[contact.name, contact.phone, contact.email].filter(Boolean).join(' ')}`,
    deal && `Deal: ${deal.title || deal.stage}`,
    `Business: ${business.name} (/businesses/${business.project_id})`,
  ].filter(Boolean).join('\n');
  const task = must(await supabase.from('tasks').insert({
    title: String(title).trim().slice(0, 200), description, priority, due_date: dueDate || null, project_id: project.id, labels: ['business'],
    ...(project.todo_board_id && project.todo_column_name ? { board_id: project.todo_board_id, column_name: project.todo_column_name } : {}),
  }).select().single(), 'Could not create the task.');
  if (deal && !deal.task_id) await supabase.from('business_deals').update({ task_id: task.id }).eq('id', deal.id);
  await supabase.from('business_activities').insert({ business_id: business.id, contact_id: contact?.id || null, deal_id: deal?.id || null, kind: 'task', summary: `Task: ${task.title}`, meta: { task_id: task.id } });
  notifyDataChanged('tasks');
  return task;
}

/* ---------------- server calls ---------------- */

export const businessApi = {
  enrich: (businessId, website) => authApi.post('/business/enrich', { businessId, website }),
  setup: () => authApi.get('/business/setup'),
  run: () => authApi.post('/business/run', {}),
  event: (businessId, type, ids = {}) => authApi.post('/business/event', { businessId, type, ...ids }),
  send: (businessId, payload) => authApi.post('/business/send', { businessId, ...payload }),
  requestReview: (businessId, payload) => authApi.post('/business/review-request', { businessId, ...payload }),
  draftReply: (businessId, reviewId) => authApi.post('/business/reviews/draft', { businessId, reviewId }),
  google: {
    status: (businessId) => authApi.get(`/business/google/status?business=${encodeURIComponent(businessId)}`),
    connect: (businessId) => authApi.post('/business/google/connect', { businessId }),
    locations: (businessId) => authApi.post('/business/google/locations', { businessId }),
    choose: (businessId, location) => authApi.post('/business/google/location', { businessId, ...location }),
    sync: (businessId) => authApi.post('/business/google/sync', { businessId }),
    reply: (businessId, reviewId, text) => authApi.post('/business/google/reply', { businessId, reviewId, text }),
    disconnect: (businessId) => authApi.post('/business/google/disconnect', { businessId }),
  },
};

/** Public pages (no sign-in). */
async function publicRequest(path, options = {}) {
  const res = await fetch(`/api/public${path}`, { headers: { 'Content-Type': 'application/json' }, ...options });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || 'Something went wrong. Try again.');
  return body;
}
export const publicApi = {
  form: (slug) => publicRequest(`/forms/${encodeURIComponent(slug)}`),
  submit: (slug, values) => publicRequest(`/forms/${encodeURIComponent(slug)}`, { method: 'POST', body: JSON.stringify(values) }),
  review: (token) => publicRequest(`/reviews/${encodeURIComponent(token)}`),
  rate: (token, payload) => publicRequest(`/reviews/${encodeURIComponent(token)}`, { method: 'POST', body: JSON.stringify(payload) }),
};

export const publicFormUrl = (slug) => `${window.location.origin}/f/${slug}`;
export const embedSnippet = (slug) => `<iframe src="${publicFormUrl(slug)}?embed=1" style="width:100%;min-height:560px;border:0" title="Contact form"></iframe>`;
