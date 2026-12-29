// ============================================================
// CTRLpanel — quick-capture widgets (Windows, Mac, phone)
//
// One dispatcher for Express + Worker. A widget signs in with its own
// revocable `ctpw_` key (hash kept in api_keys, beside the nutrition keys,
// which have a different prefix and are refused here, and vice versa).
// The key can only list, add and move tasks on the owner's main board.
//
//   GET  /api/widget/tasks                          board, columns, open tasks (newest first)
//   POST /api/widget/tasks {text,column?,id?,today?} add; `id` (UUID) makes a retry safe
//   POST /api/widget/move  {id,column?}              no column = done
// ============================================================
import { createHash } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { columnsOf, primaryBoard } from '../src/lib/boards.js';
import { doneColumn, parseCapture, taskRowFromCapture } from '../src/lib/commandPalette.js';
import { KANBAN_COLUMNS } from '../src/lib/mockData.js';

const MAX_BODY = 8192;
const MAX_TITLE = 500;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TASK_FIELDS = 'id,title,column_name,priority,due_date,created_at';

class WidgetError extends Error {
  constructor(message, status, code) { super(message); this.status = status; this.code = code; }
}
const fail = (message, status = 400, code = 'invalid') => new WidgetError(message, status, code);
const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
});

function admin() {
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw fail('Widgets are not configured on the server.', 503, 'storage');
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
const checked = ({ data, error }) => {
  if (error) throw fail('Your tasks are unavailable right now. Try again.', 503, 'storage');
  return data;
};

async function ownerOf(db, request) {
  const raw = /^Bearer (ctpw_[a-f0-9]{48})$/.exec(request.headers.get('authorization') || '')?.[1];
  if (!raw) throw fail('This widget key isn’t valid. Create one in Settings → Widgets.', 401, 'key');
  const hash = createHash('sha256').update(raw).digest('hex');
  const row = checked(await db.from('api_keys').select('id,user_id,last_used_at').eq('key_hash', hash).maybeSingle());
  if (!row) throw fail('This widget key was revoked. Create a new one in Settings → Widgets.', 401, 'key');
  // Widgets poll every minute; stamping "last used" that often would be needless writes.
  if (!row.last_used_at || Date.now() - Date.parse(row.last_used_at) > 300000) {
    await db.from('api_keys').update({ last_used_at: new Date().toISOString() }).eq('id', row.id).then(() => {}, () => {});
  }
  return row.user_id;
}

/** The same board the dashboard opens, with its default columns filled in. */
async function mainBoard(db, userId) {
  const mine = (table, fields) => db.from(table).select(fields).eq('user_id', userId);
  const [boards, projects, tasks] = (await Promise.all([
    mine('boards', 'id,name,columns,created_at'), mine('projects', 'todo_board_id'), mine('tasks', 'board_id,column_name'),
  ])).map(checked);
  const board = primaryBoard(boards, { projects, tasks });
  if (!board) throw fail('Create a task board in Velvet Ox first.', 409, 'no_board');
  return { ...board, columns: columnsOf(board, KANBAN_COLUMNS) };
}

const shape = (t) => ({ id: t.id, title: t.title, column: t.column_name, priority: t.priority, due: t.due_date });

async function listTasks(db, userId) {
  const board = await mainBoard(db, userId);
  const done = doneColumn(board);
  const rows = checked(await db.from('tasks').select(TASK_FIELDS).eq('user_id', userId).eq('board_id', board.id)
    .neq('column_name', done).order('created_at', { ascending: false }).limit(300));
  return { board: { id: board.id, name: board.name }, columns: board.columns.filter((c) => c !== done), tasks: rows.map(shape) };
}

// "@tomorrow" means the device's tomorrow; the Worker's own clock is UTC.
function localNoon(today) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(today || '');
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12) : new Date();
}

async function addTask(db, userId, body) {
  if (typeof body.text !== 'string') throw fail('Type an idea first.');
  if (body.id != null && !UUID.test(body.id)) throw fail('id must be a UUID.');
  const capture = parseCapture(body.text, localNoon(body.today));
  if (!capture.title) throw fail('Type an idea first.');
  if (capture.title.length > MAX_TITLE) throw fail(`Keep an idea under ${MAX_TITLE} characters.`);
  const board = await mainBoard(db, userId);
  const column = body.column || board.columns[0];
  if (!board.columns.includes(column)) throw fail(`“${column}” is no longer a list on ${board.name}. Refresh the widget.`, 409, 'column');
  const row = { ...taskRowFromCapture(capture, board), column_name: column, user_id: userId, ...(body.id ? { id: body.id } : {}) };
  const { data, error } = await db.from('tasks').insert(row).select(TASK_FIELDS).single();
  if (error?.code === '23505' && body.id) {
    // The first attempt was saved but its answer got lost: report that task, never a second one.
    const saved = checked(await db.from('tasks').select(TASK_FIELDS).eq('id', body.id).eq('user_id', userId).maybeSingle());
    if (!saved) throw fail('That id is already in use.', 409, 'conflict');
    return { task: shape(saved), replayed: true };
  }
  if (error || !data?.id) throw fail('The idea wasn’t saved. Try again.', 503, 'storage');
  return { task: shape(data), replayed: false };
}

async function moveTask(db, userId, body) {
  if (!UUID.test(body.id || '')) throw fail('Choose a task first.');
  const board = await mainBoard(db, userId);
  const column = body.column || doneColumn(board);
  if (!board.columns.includes(column)) throw fail(`“${column}” is no longer a list on ${board.name}. Refresh the widget.`, 409, 'column');
  const row = checked(await db.from('tasks').update({ column_name: column }).eq('id', body.id).eq('user_id', userId)
    .eq('board_id', board.id).select(TASK_FIELDS).maybeSingle());
  if (!row) throw fail('That task is no longer on this board.', 404, 'not_found');
  return { task: shape(row) };
}

export async function handleWidgetRequest(request, { client } = {}) {
  try {
    const route = `${request.method} ${new URL(request.url).pathname.replace(/^\/api\/widget\/?/, '').replace(/\/$/, '')}`;
    const run = { 'GET tasks': listTasks, 'POST tasks': addTask, 'POST move': moveTask }[route];
    if (!run) throw fail('Not found.', 404, 'not_found');
    let body = {};
    if (request.method === 'POST') {
      const raw = await request.text();
      if (raw.length > MAX_BODY) throw fail('That idea is too long.', 413, 'too_large');
      try { body = JSON.parse(raw); } catch { throw fail('Invalid JSON.'); }
      if (!body || typeof body !== 'object' || Array.isArray(body)) throw fail('A JSON object is required.');
    }
    const db = client || admin();
    return json(await run(db, await ownerOf(db, request), body));
  } catch (e) {
    if (e instanceof WidgetError) return json({ error: e.message, code: e.code }, e.status);
    return json({ error: 'The widget request failed. Try again.', code: 'internal' }, 500);
  }
}
