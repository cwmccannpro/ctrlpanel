// CTRLpanel Capture for iPhone. Runs in the free Scriptable app.
// 1. New script in Scriptable, paste this, name it "CTRLpanel", run it once and paste your key.
// 2. Add a Scriptable widget to the Home Screen (or Lock Screen) and choose this script.
//    Optional: set the widget's Parameter to a list name, such as Future.
const SERVER = 'https://ctrlpanel.cwmccann.pro';
const KEY = 'ctrlpanel-widget-key';
const DRAFT = 'ctrlpanel-widget-draft';
const CACHE = 'ctrlpanel-widget-cache';
const wanted = String(args.widgetParameter || '').trim();

const pad = (n) => String(n).padStart(2, '0');
const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const read = (name) => (Keychain.contains(name) ? Keychain.get(name) : '');
const forget = (name) => { if (Keychain.contains(name)) Keychain.remove(name); };

async function api(path, body) {
  const r = new Request(`${SERVER}/api/widget/${path}`);
  r.headers = { Authorization: `Bearer ${read(KEY)}`, 'Content-Type': 'application/json' };
  r.timeoutInterval = 15;
  if (body) { r.method = 'POST'; r.body = JSON.stringify(body); }
  let out;
  try { out = await r.loadJSON(); } catch (e) { throw new Error('No connection to Velvet Ox.'); }
  if (r.response.statusCode === 401) forget(KEY);
  if (r.response.statusCode >= 400) throw new Error(out.error || 'Velvet Ox didn’t answer. Try again.');
  return out;
}
async function tell(title, message) {
  const a = new Alert(); a.title = title; a.message = message || ''; a.addAction('OK'); await a.present();
}
async function connect() {
  const a = new Alert();
  a.title = 'Connect Velvet Ox'; a.message = 'Paste the key from Settings → Widgets.';
  a.addSecureTextField('ctpw_…'); a.addAction('Connect'); a.addCancelAction('Cancel');
  if ((await a.present()) < 0) return false;
  const key = a.textFieldValue(0).trim();
  if (!/^ctpw_[a-f0-9]{48}$/.test(key)) { await tell('That isn’t a widget key', 'It starts with ctpw_.'); return false; }
  Keychain.set(KEY, key);
  return true;
}
const pick = (data, name) => data.columns.find((c) => c.toLowerCase() === String(name || '').toLowerCase()) || data.columns[0];

// The typed text and its id are kept until CTRLpanel confirms, so nothing is lost or added twice.
async function capture(list) {
  let draft = read(DRAFT) ? JSON.parse(read(DRAFT)) : null;
  const a = new Alert();
  a.title = 'New idea'; a.message = draft ? 'Your last idea wasn’t saved. Try it again.' : `Goes to ${list || 'your first list'}. @friday and !high work too.`;
  a.addTextField('What’s on your mind?', draft ? draft.text : '');
  a.addAction('Add'); a.addAction('Add and write another'); a.addAction('See my list'); a.addCancelAction('Cancel');
  const choice = await a.present();
  if (choice < 0) { forget(DRAFT); return 'stop'; }
  if (choice === 2) return 'list';
  const text = a.textFieldValue(0).trim();
  if (!text) return 'stop';
  if (!draft || draft.text !== text) draft = { text, id: UUID.string().toLowerCase(), column: list || undefined };
  Keychain.set(DRAFT, JSON.stringify(draft));
  await api('tasks', { ...draft, today: today() });
  forget(DRAFT);
  return choice === 1 ? 'again' : 'stop';
}
async function showList(list) {
  const data = await api('tasks');
  const name = pick(data, list);
  const table = new UITable(); table.showSeparators = true;
  const fill = () => {
    table.removeAllRows();
    const head = new UITableRow(); head.isHeader = true; head.addText(name, 'Tap a task to finish it'); table.addRow(head);
    for (const t of data.tasks.filter((x) => x.column === name)) {
      const row = new UITableRow(); row.dismissOnSelect = false; row.addText(t.title, t.due || '');
      row.onSelect = async () => {
        try { await api('move', { id: t.id }); data.tasks = data.tasks.filter((x) => x.id !== t.id); fill(); table.reload(); }
        catch (e) { await tell('Not finished', e.message); }
      };
      table.addRow(row);
    }
  };
  fill(); await table.present();
}

// iPhones don't let Scriptable blur the wallpaper, so the glass is painted: the app's aurora under
// a dark tint, with light catching the top edge. Lock Screen sizes use the system's own glass.
function glass(w) {
  const g = new LinearGradient();
  g.colors = [new Color('#2c6f86'), new Color('#23456f'), new Color('#262a5e'), new Color('#4a3263')];
  g.locations = [0, 0.32, 0.68, 1]; g.startPoint = new Point(0, 0); g.endPoint = new Point(1, 1);
  w.backgroundGradient = g;
}
function lens(stack, radius, colors = [new Color('#ffffff', 0.3), new Color('#ffffff', 0.1), new Color('#ffffff', 0.17)]) {
  const g = new LinearGradient();
  g.colors = colors;
  g.locations = [0, 0.55, 1]; g.startPoint = new Point(0, 0); g.endPoint = new Point(0.4, 1);
  stack.backgroundGradient = g; stack.cornerRadius = radius; stack.borderWidth = 1; stack.borderColor = new Color('#ffffff', 0.32);
}

async function widget() {
  const small = config.widgetFamily === 'small';
  const lock = String(config.widgetFamily || '').startsWith('accessory');
  const w = new ListWidget();
  w.url = URLScheme.forRunningScript() + (wanted ? `?list=${encodeURIComponent(wanted)}` : '');
  if (config.widgetFamily === 'accessoryCircular') {
    w.addAccessoryWidgetBackground = true;
    const row = w.addStack(); row.addSpacer(); const plus = row.addText('+'); plus.font = Font.boldSystemFont(30); row.addSpacer();
    return w;
  }
  let data; let note = '';
  try {
    if (!read(KEY)) throw new Error('Tap to connect Velvet Ox.');
    data = await api('tasks'); Keychain.set(CACHE, JSON.stringify(data));
  } catch (e) { note = e.message; data = read(KEY) && read(CACHE) ? JSON.parse(read(CACHE)) : null; }
  const name = data ? pick(data, wanted) : 'Velvet Ox';
  const tasks = data ? data.tasks.filter((t) => t.column === name) : [];
  const ink = lock ? Color.white() : new Color('#edf1f5');
  if (lock) w.addAccessoryWidgetBackground = true;
  else { glass(w); w.setPadding(14, 14, 12, 14); }
  const head = w.addStack(); head.centerAlignContent();
  const pill = lock ? head : head.addStack();
  if (!lock) { lens(pill, 13); pill.setPadding(4, 11, 4, 11); }
  const title = pill.addText(name); title.font = Font.semiboldSystemFont(lock ? 12 : 14); title.textColor = ink; title.lineLimit = 1;
  head.addSpacer();
  const knob = lock ? head : head.addStack();
  if (!lock) { knob.size = new Size(28, 28); knob.centerAlignContent(); lens(knob, 14, [new Color('#ff5a60'), new Color('#f52229'), new Color('#de1a21')]); }
  const plus = knob.addText('+'); plus.font = Font.boldSystemFont(lock ? 14 : 18); plus.textColor = lock ? ink : Color.white();
  const room = lock ? 2 : small ? 4 : config.widgetFamily === 'large' ? 11 : 4;
  for (const t of tasks.slice(0, room)) {
    if (!lock) w.addSpacer(5);
    const line = w.addText(`${lock ? '' : '○  '}${t.title}`); line.font = Font.systemFont(lock ? 11 : 13); line.textColor = ink; line.lineLimit = 1;
  }
  if (!lock) w.addSpacer();
  const foot = note || (tasks.length > room ? `${tasks.length - room} more` : tasks.length ? '' : 'Tap + to write an idea');
  if (foot && !lock) { const f = w.addText(foot); f.font = Font.systemFont(11); f.textColor = new Color('#d3d9df'); f.lineLimit = 2; }
  w.refreshAfterDate = new Date(Date.now() + 15 * 60000);
  return w;
}

if (config.runsInWidget || config.runsInAccessoryWidget) {
  Script.setWidget(await widget());
} else {
  try {
    if (read(KEY) || (await connect())) {
      const list = String(args.queryParameters.list || wanted || '').trim();
      let next = 'again';
      while (next === 'again') next = await capture(list);
      if (next === 'list') await showList(list);
    }
  } catch (e) { await tell('Not saved yet', `${e.message} Your text is kept for next time.`); }
}
Script.complete();
