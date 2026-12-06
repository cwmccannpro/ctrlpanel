import { backendReady, getStatus, listEvents } from './google.js';
import { listConnectedIcloudEvents } from './caldav.js';
import { icalEvents } from './ical.js';
import { handleSheetsRequest } from './sheets.js';
import { readFinanceWorkbook } from './financeSheets.js';
import { mergeCalendarSources } from '../src/lib/calendarEdit.js';
import { sanitizeFeeds } from '../src/lib/icalFeeds.js';
import { financeSummary, financeViewData } from '../src/lib/financeSheet.js';
import { projectCrmPath, projectPath } from '../src/lib/projectRoutes.js';
import { doneColumn } from '../src/lib/commandPalette.js';
import { containsSecret } from '../src/lib/containsSecret.js';
import { sanitizeBlocks } from '../src/lib/taskBlocks.js';

const DAY = 86400000;
const priority = { Urgent: 0, High: 1, Medium: 2, Low: 3 };
const contactFields = /^(business( name| type)?|company( name)?|lead( name| temp| temperature| status)?|contact( name)?|name|status|stage|priority|service|last (touch|contact|contacted|called)|next (touch|contact|step|follow up)|follow up( date| status)?|due date|times called)$/i;

function compact(row, textLimit = 350) {
  return Object.fromEntries(Object.entries(row).map(([key, value]) =>
    [key, typeof value !== 'string' ? value : containsSecret(value) ? '[Credential-like text omitted]' : value.slice(0, textLimit)]));
}

export async function buildWorkspaceSnapshot(db, user, now, timeZone) {
  const sources = new Set();
  const unavailable = new Set();
  const limited = new Set();
  const since = (days) => new Date(now - days * DAY).toISOString();
  const { year, month, day } = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(now).map(({ type, value }) => [type, value]));
  const localDate = `${year}-${month}-${day}`;
  const range = { timeMin: since(1), timeMax: new Date(now + 7 * DAY).toISOString(), tz: timeZone };
  const read = (table, cols) => db.from(table).select(cols).eq('user_id', user.id);

  async function rows(label, query, limit, textLimit) {
    try {
      const { data, error } = await query.limit(limit + 1).abortSignal(AbortSignal.timeout(15_000));
      if (error) throw error;
      sources.add(label);
      if (data.length > limit) limited.add(label);
      return data.slice(0, limit).map((row) => compact(row, textLimit));
    } catch {
      unavailable.add(label);
      return [];
    }
  }

  async function connected(label, fn, fallback = null) {
    try {
      const result = await fn();
      if (result != null) sources.add(label);
      return result ?? fallback;
    } catch {
      unavailable.add(label);
      return fallback;
    }
  }

  const settings = await connected('Workspace settings', async () => {
    const { data, error } = await read('user_settings', 'ui_preferences').maybeSingle();
    if (error || !data) throw new Error('Workspace settings unavailable.');
    return data.ui_preferences || {};
  }, {});

  const [boards, tasks, projects, crmBoards, contacts, notes, habits, checks, meals, goals, weight, training, supplements, books,
    youtube, instagram, x, tiktok, base, apple, feeds, finance] = await Promise.all([
    rows('To Do boards', read('boards', 'id,name,columns').order('created_at'), 60),
    rows('To Do tasks', read('tasks', 'id,title,description,board_id,column_name,priority,due_date')
      .or('column_name.is.null,column_name.not.ilike.done').order('due_date', { nullsFirst: false }).order('created_at', { ascending: false }), 120),
    rows('Projects', read('projects', 'id,name,status,description,goal,crm_board_id').order('created_at', { ascending: false }), 40),
    rows('CRM boards', read('crm_boards', 'id,name,columns,spreadsheet_id,sheet_name').order('created_at'), 40),
    rows('CRM contacts', read('crm_contacts', 'board_id,business_name,business_type,service,lead_temp,last_touch,times_called,left_voicemail,custom')
      .order('last_touch', { ascending: false }).order('created_at', { ascending: false }), 100),
    rows('Context', read('knowledge_notes', 'title,folder,content,updated_at').order('pinned', { ascending: false }).order('updated_at', { ascending: false }), 16, 2200),
    rows('Habits', read('habits', 'id,name').eq('active', true).order('created_at'), 30),
    rows('Habit check-ins', read('habit_logs', 'habit_id,log_date,completed').gte('log_date', since(7).slice(0, 10)).order('log_date', { ascending: false }), 120),
    rows('Nutrition', read('nutrition_logs', 'meal_name,calories,protein,carbs,fat,logged_at').gte('logged_at', since(7)).order('logged_at', { ascending: false }), 50),
    rows('Nutrition targets', read('user_goals', 'calories,protein,carbs,fat').order('updated_at', { ascending: false }), 1),
    rows('Weight', read('weight_logs', 'weight,logged_at').gte('logged_at', since(14)).order('logged_at', { ascending: false }), 14),
    rows('Fitness', read('fitness_schedule', 'day_of_week,workout_type').order('day_of_week'), 7),
    rows('Supplements', read('supplements', 'name,timing,units_remaining').eq('enabled', true).order('created_at'), 30),
    rows('Read', read('read_books', 'title,author,progress,finished,last_read_at').eq('deleting', false).order('last_read_at', { ascending: false, nullsFirst: false }), 20),
    rows('YouTube', read('youtube_channels', 'title,subscriber_count,video_count,view_count').order('updated_at', { ascending: false }), 10),
    rows('Instagram', read('instagram_accounts', 'username,followers_count,media_count').order('updated_at', { ascending: false }), 10),
    rows('X', read('x_accounts', 'username,followers_count,tweet_count').order('updated_at', { ascending: false }), 10),
    rows('TikTok', read('tiktok_accounts', 'name,followers_count,likes_count,video_count').order('updated_at', { ascending: false }), 10),
    (async () => {
      const google = await connected('Google Calendar', async () => {
        if (!backendReady() || !(await getStatus(user.id)).connected) return null;
        return listEvents(user.id, range);
      });
      if (google?.errors.length) unavailable.add('Some Google calendars');
      return google?.events ?? rows('Local calendar', read('calendar_events', 'title,starts_at,ends_at')
        .or(`ends_at.gte.${range.timeMin},starts_at.gte.${range.timeMin}`).lt('starts_at', range.timeMax).order('starts_at'), 60);
    })(),
    connected('iCloud Calendar', async () => {
      const result = await listConnectedIcloudEvents(db, user.id, range);
      if (result?.errors.length) unavailable.add('Some iCloud calendars');
      return result;
    }),
    connected('Calendar feeds', async () => {
      const configured = sanitizeFeeds(settings.calendar?.feeds);
      if (!configured.length) return null;
      const result = await icalEvents({ ...range, feeds: configured });
      if (result.feeds.some((feed) => !feed.ok)) unavailable.add('Some calendar feeds');
      return result;
    }),
    connected('Finance', async () => {
      if (!settings.finance?.spreadsheetId) return null;
      const { tables } = await readFinanceWorkbook(settings.finance.spreadsheetId, user.email, ['accounts', 'income', 'budget', 'transactions']);
      const monthKey = localDate.slice(0, 7);
      const { assets, spent, earned, plannedExpenses, reserve, unknownBalances } = financeSummary(financeViewData(tables), monthKey);
      return { month: monthKey, assets, spent, earned, plannedExpenses, reserve, unknownBalances };
    }),
  ]);

  const linkedBoards = crmBoards.filter((board) => board.spreadsheet_id);
  if (linkedBoards.length > 4) limited.add('CRM Sheets');
  const sheetContacts = (await Promise.all(linkedBoards.slice(0, 4).map((board) => connected('CRM Sheets', async () => {
    const result = await handleSheetsRequest('GET', 'values', { id: board.spreadsheet_id, sheet: board.sheet_name }, {}, { user, maxRows: 35, excludeFinance: true });
    if (result.status !== 200) throw new Error('Could not read CRM sheet.');
    if (result.json.truncated) limited.add('CRM Sheets');
    const columns = result.json.headers.map((header, index) => [header.replace(/[_-]/g, ' ').trim(), index])
      .filter(([header]) => contactFields.test(header));
    if (!columns.length && result.json.rows.length) unavailable.add('CRM Sheets with unrecognized columns');
    return result.json.rows.map(({ cells }) => ({
      board_id: board.id,
      ...compact(Object.fromEntries(columns.filter(([, index]) => cells[index]).map(([key, index]) => [key, cells[index]]))),
    })).filter((row) => Object.keys(row).length > 1);
  }, [])))).flat();

  const allEvents = mergeCalendarSources({ base, icloud: apple?.events, feeds: feeds?.events });
  const upcoming = [];
  const recent = [];
  for (const event of allEvents) {
    const { starts_at, ends_at } = event;
    const pending = starts_at?.length === 10 ? starts_at >= localDate || ends_at > localDate : Date.parse(ends_at || starts_at) >= now;
    (pending ? upcoming : recent).push(event);
  }
  if (upcoming.length > 50 || recent.length > 15) limited.add('Calendar events');
  const boardById = new Map(boards.map((board) => [board.id, board]));
  const crmById = new Map(crmBoards.map((board) => [board.id, board]));
  const localContacts = contacts.flatMap(({ board_id, custom, ...contact }) => {
    const board = crmById.get(board_id);
    if (board?.spreadsheet_id) return [];
    const fields = Array.isArray(board?.columns) ? board.columns : [];
    const followUp = Object.fromEntries(fields.filter((field) => contactFields.test(field?.label) && typeof custom?.[field.key] === 'string')
      .map(({ label, key }) => [label, custom[key]]));
    return [{ ...compact(followUp), ...contact, board_id }];
  });
  const blocks = sanitizeBlocks(settings.calendar?.blocks);
  const actionable = tasks.filter((task) => !task.column_name || task.column_name !== doneColumn(boardById.get(task.board_id)))
    .sort((a, b) => (a.due_date || '9999').localeCompare(b.due_date || '9999') || (priority[a.priority] ?? 4) - (priority[b.priority] ?? 4));
  const candidates = [];
  function candidate(source, path, details) {
    const id = String(candidates.length + 1);
    candidates.push({ id, source, path });
    return { id, ...details };
  }

  const context = {
    now: new Date(now).toISOString(), localDate, timeZone,
    tasks: actionable.map(({ id, board_id, ...task }) => candidate('To Do', board_id ? `/todo/${board_id}` : '/todo', {
      ...task, board: boardById.get(board_id)?.name, planned: blocks[id],
    })),
    calendar: upcoming.slice(0, 50).map(({ title, starts_at, ends_at, all_day }) =>
      candidate('Calendar', '/calendar', compact({ title, starts_at, ends_at, all_day }))),
    recentCalendar: recent.slice(-15)
      .map(({ title, starts_at, ends_at, all_day }) => compact({ title, starts_at, ends_at, all_day })),
    crm: [...localContacts, ...sheetContacts]
      .map(({ board_id, ...contact }) => candidate('CRM', projectCrmPath(projects, board_id), { ...contact, board: crmById.get(board_id)?.name })),
    projects: projects.map(({ id, crm_board_id, ...project }) => project.status === 'Active'
      ? candidate('Projects', projectPath(id), project) : project),
    notes, habits, checks, meals, goals, weight, training, supplements, books, finance,
    socials: { youtube, instagram, x, tiktok },
  };
  return {
    context, candidates,
    coverage: { sources: [...sources].sort(), unavailable: [...unavailable].sort(), limited: [...limited].sort() },
  };
}
