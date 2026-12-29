// The /widget capture page: opened in a browser, added to a home screen, or shown
// inside the Mac desktop widget (?shell=mac). Uses the same API as the other widgets.
(() => {
  const $ = (id) => document.getElementById(id);
  const store = {
    get: (k) => { try { return localStorage.getItem(`ctrlpanel-widget-${k}`) || ''; } catch { return ''; } },
    set: (k, v) => { try { v ? localStorage.setItem(`ctrlpanel-widget-${k}`, v) : localStorage.removeItem(`ctrlpanel-widget-${k}`); } catch { /* private mode: lasts until closed */ } },
  };
  if (new URLSearchParams(location.search).has('shell')) document.body.classList.add('shell');
  let key = store.get('key');
  let column = store.get('column');
  let data = null;
  let draft = null; // { text, column, id }: a failed save keeps its id, so a retry can't add it twice
  let undo = null;
  let busy = false;

  const today = () => { const d = new Date(); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-'); };
  const newId = () => {
    const b = crypto.getRandomValues(new Uint8Array(16)); b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
    const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
  };
  const say = (text, bad = false) => { $('status').textContent = text; $('status').className = bad ? 'bad' : ''; };

  async function api(path, body) {
    let res;
    try {
      res = await fetch(`/api/widget/${path}`, {
        method: body ? 'POST' : 'GET', cache: 'no-store', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
    } catch { throw new Error('No connection.'); }
    const out = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error(out.error || 'Velvet Ox didn’t answer. Try again.'), { status: res.status });
    return out;
  }

  function render() {
    const ready = Boolean(data);
    $('setup').hidden = Boolean(key);
    $('add').hidden = !key;
    $('forget').hidden = !key;
    $('undo').hidden = !undo;
    $('columns').replaceChildren(...(ready ? data.columns : []).map((name) => {
      const b = document.createElement('button');
      b.type = 'button'; b.textContent = name; b.setAttribute('aria-pressed', String(name === column));
      b.onclick = () => { column = name; store.set('column', name); render(); $('text').focus(); };
      return b;
    }));
    const rows = ready ? data.tasks.filter((t) => t.column === column) : [];
    $('tasks').replaceChildren(...rows.map((t) => {
      const li = document.createElement('li');
      const b = document.createElement('button'); b.type = 'button'; b.setAttribute('aria-label', `Finish ${t.title}`); b.onclick = () => finish(t);
      const s = document.createElement('span'); s.textContent = t.title;
      li.append(b, s);
      const late = t.due && t.due < today();
      const note = [t.priority === 'Urgent' || t.priority === 'High' ? t.priority : '', t.due ? new Date(`${t.due}T12:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : ''].filter(Boolean).join(' · ');
      if (note) { const m = document.createElement('small'); m.textContent = note; if (late || t.priority === 'Urgent') m.className = 'hot'; li.append(m); }
      return li;
    }));
    if (ready && !rows.length) { const li = document.createElement('li'); li.className = 'empty'; li.textContent = `Nothing in ${column} yet.`; $('tasks').append(li); }
  }

  function failed(e) {
    if (e.status === 401) { key = ''; data = null; store.set('key', ''); render(); $('key').focus(); }
    say(e.message, true);
  }
  async function load() {
    if (!key || busy) return;
    try {
      const next = await api('tasks');
      if (busy) return; // a save started meanwhile; its own refresh is newer
      data = next;
      if (!data.columns.includes(column)) column = data.columns[0];
      render();
      if ($('status').className === 'bad' && !draft) say('');
    } catch (e) { failed(e); }
  }
  async function change(work) {
    if (busy) return;
    busy = true; $('add').querySelector('button').disabled = true;
    try { await work(); } catch (e) { failed(e); } finally { busy = false; $('add').querySelector('button').disabled = false; }
    await load();
  }
  const finish = (t) => change(async () => {
    await api('move', { id: t.id });
    undo = t; data.tasks = data.tasks.filter((x) => x.id !== t.id); say(`Finished “${t.title}”`); render();
  });
  $('undo').onclick = () => change(async () => { await api('move', { id: undo.id, column: undo.column }); undo = null; say('Put back.'); render(); });

  $('add').onsubmit = (e) => {
    e.preventDefault();
    const text = $('text').value.trim();
    if (!text) return;
    change(async () => {
      if (!draft || draft.text !== text || draft.column !== column) draft = { text, column, id: newId() };
      const { task } = await api('tasks', { ...draft, column: column || undefined, today: today() });
      draft = null; undo = null; $('text').value = '';
      if (data && !data.tasks.some((t) => t.id === task.id)) data.tasks.unshift(task);
      say(`Added to ${task.column}`); render(); $('text').focus();
    });
  };
  $('setup').onsubmit = (e) => {
    e.preventDefault();
    key = $('key').value.trim(); $('key').value = '';
    if (!/^ctpw_[a-f0-9]{48}$/.test(key)) { key = ''; return say('That doesn’t look like a widget key. It starts with ctpw_.', true); }
    store.set('key', key); say(''); render(); load().then(() => key && $('text').focus());
  };
  $('forget').onclick = () => { key = ''; data = null; undo = null; draft = null; store.set('key', ''); say(''); render(); $('key').focus(); };

  render();
  if (key) { load(); $('text').focus(); } else say('Create a key in Velvet Ox → Settings → Widgets.');
  setInterval(() => document.visibilityState !== 'hidden' && load(), 60000);
  document.addEventListener('visibilitychange', () => document.visibilityState !== 'hidden' && load());
  window.addEventListener('focus', load);
})();
