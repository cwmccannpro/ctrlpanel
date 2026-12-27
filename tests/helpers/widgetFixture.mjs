// In-memory stand-in for the few Supabase calls backend/widget.js makes. Used by
// the tests and, run directly, as a local server for trying a widget by hand:
//   node tests/helpers/widgetFixture.mjs 3199
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { handleWidgetRequest } from '../../backend/widget.js';

export const KEY = `ctpw_${'a'.repeat(48)}`;
export const OTHER_KEY = `ctpw_${'b'.repeat(48)}`;
const sha = (s) => createHash('sha256').update(s).digest('hex');
const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

export function fixture() {
  const task = (n, title, column_name, extra = {}) => ({ id: uuid(n), user_id: 'me', board_id: 'life', title, column_name, priority: 'Medium', due_date: null, created_at: `2026-12-0${n}T12:00:00Z`, ...extra });
  const tables = {
    api_keys: [{ id: 'k1', user_id: 'me', key_hash: sha(KEY) }, { id: 'k2', user_id: 'other', key_hash: sha(OTHER_KEY) }],
    boards: [
      { id: 'clients', user_id: 'me', name: 'Clients', columns: ['Onyx', 'Done'], created_at: '2026-12-21' },
      { id: 'life', user_id: 'me', name: 'CWM', columns: ['General', 'Content Engine', 'Future', 'Done'], created_at: '2026-10-08' },
      { id: 'theirs', user_id: 'other', name: 'Theirs', columns: null, created_at: '2026-10-08' },
    ],
    projects: [{ user_id: 'me', todo_board_id: 'life' }, { user_id: 'me', todo_board_id: 'life' }, { user_id: 'me', todo_board_id: 'clients' }],
    tasks: [
      task(1, 'Renew passport', 'General', { due_date: '2026-12-30' }), task(2, 'Fix the garage light', 'General', { priority: 'High' }),
      task(3, 'Episode idea', 'Content Engine'), task(4, 'Already finished', 'Done'),
      task(5, 'Client work', 'Onyx', { board_id: 'clients' }), task(6, 'Private', 'Backlog', { board_id: 'theirs', user_id: 'other' }),
    ],
  };
  const state = { tables, down: false, writes: 0 };
  let next = 100;
  const from = (table) => {
    const filters = [];
    let op = 'select'; let values; let single = false; let max = Infinity; let order;
    const run = () => {
      if (state.down) return { data: null, error: { code: '57P01', message: 'private database detail' } };
      const rows = tables[table];
      if (op === 'insert') {
        const row = { id: uuid(next++), created_at: new Date().toISOString(), ...values };
        if (rows.some((r) => r.id === row.id)) return { data: null, error: { code: '23505' } };
        rows.push(row); state.writes++;
        return { data: { ...row }, error: null };
      }
      let hit = rows.filter((r) => filters.every((f) => f(r)));
      if (op === 'update') hit.forEach((r) => Object.assign(r, values));
      if (order) hit = [...hit].sort((a, b) => b[order].localeCompare(a[order]));
      hit = hit.slice(0, max).map((r) => ({ ...r }));
      return { data: single ? hit[0] || null : hit, error: null };
    };
    const q = {
      select: () => q, eq: (k, v) => { filters.push((r) => r[k] === v); return q; }, neq: (k, v) => { filters.push((r) => r[k] !== v); return q; },
      order: (k) => { order = k; return q; }, limit: (n) => { max = n; return q; },
      insert: (v) => { op = 'insert'; values = v; return q; }, update: (v) => { op = 'update'; values = v; return q; },
      single: () => { single = true; return q; }, maybeSingle: () => { single = true; return q; },
      then: (ok, no) => Promise.resolve().then(run).then(ok, no),
    };
    return q;
  };
  return Object.assign(state, { client: { from } });
}

export const call = (db, method, path, body, key = KEY) => handleWidgetRequest(new Request(`https://ctrlpanel.test/api/widget/${path}`, {
  method, headers: { authorization: `Bearer ${key}` }, ...(body === undefined ? {} : { body: typeof body === 'string' ? body : JSON.stringify(body) }),
}), { client: db.client });

const port = Number(process.argv[1]?.endsWith('widgetFixture.mjs') && process.argv[2]);
if (port) {
  const db = fixture();
  createServer(async (req, res) => {
    const url = new URL(req.url, `http://127.0.0.1:${port}`);
    if (url.pathname === '/__state') return res.end(JSON.stringify(db.tables.tasks));
    if (url.pathname === '/__down') { db.down = url.searchParams.get('on') === '1'; return res.end('ok'); }
    if (url.pathname.startsWith('/api/widget/')) {
      const chunks = []; for await (const c of req) chunks.push(c);
      const r = await handleWidgetRequest(new Request(url, { method: req.method, headers: { authorization: req.headers.authorization || '' }, ...(req.method === 'POST' ? { body: Buffer.concat(chunks).toString() } : {}) }), { client: db.client });
      res.writeHead(r.status, { 'content-type': 'application/json; charset=utf-8' });
      return res.end(await r.text());
    }
    const file = url.pathname === '/widget' ? 'widget.html' : url.pathname.slice(1);
    if (!/^(widget\.html|widgets\/[\w.-]+|icons\/[\w.-]+|favicon\.svg)$/.test(file)) { res.writeHead(404); return res.end(); }
    try {
      const data = await readFile(new URL(`../../public/${file}`, import.meta.url));
      res.writeHead(200, { 'content-type': file.endsWith('.html') ? 'text/html; charset=utf-8' : file.endsWith('.js') ? 'text/javascript' : file.endsWith('.svg') ? 'image/svg+xml' : 'text/plain' });
      res.end(data);
    } catch { res.writeHead(404); res.end(); }
  }).listen(port, '127.0.0.1', () => console.log(`Widget fixture on http://127.0.0.1:${port} with key ${KEY}`));
}
