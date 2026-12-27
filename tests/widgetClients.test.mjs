import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { call, fixture, KEY } from './helpers/widgetFixture.mjs';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const AsyncFunction = (async () => {}).constructor;

/** Runs the iPhone script against a stand-in for the Scriptable app and the real API code. */
async function runIphone(db, { keychain = {}, family, answers = [], parameter = '', offline = false, loseReply = false } = {}) {
  const alerts = []; const texts = []; const sent = []; let shown = null; let completed = false;
  const any = () => new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => '' : any()), apply: () => any(), construct: () => any(), set: () => true });
  class Alert {
    constructor() { this.fields = []; this.actions = []; }
    addAction(a) { this.actions.push(a); } addCancelAction() {}
    addTextField(p, v) { this.fields.push(v || ''); } addSecureTextField() { this.fields.push(''); }
    textFieldValue(i) { return this.fields[i]; }
    async present() {
      alerts.push(this);
      if (this.actions[0] === 'OK') return 0;
      const next = answers.shift(); if (!next) return -1;
      if (next.text !== undefined) this.fields[0] = next.text;
      return this.actions.indexOf(next.tap);
    }
  }
  class Request {
    constructor(url) { this.url = url; }
    async loadJSON() {
      if (offline) throw new Error('offline');
      const body = this.body && JSON.parse(this.body); if (body) sent.push(body);
      const r = await call(db, this.method || 'GET', this.url.split('/api/widget/')[1], body, this.headers.Authorization.slice(7));
      if (loseReply && body) throw new Error('lost');
      this.response = { statusCode: r.status };
      return r.json();
    }
  }
  const stack = () => ({ addText: (t) => { texts.push(t); return {}; }, addSpacer() {}, addStack: stack, setPadding() {}, centerAlignContent() {} });
  class LinearGradient { set colors(c) { this.c = c; } set locations(l) { assert.equal(l.length, this.c.length); } }
  const globals = {
    LinearGradient, Point: function () {}, Size: function () {},
    args: { widgetParameter: parameter, queryParameters: {} }, config: { runsInWidget: Boolean(family), widgetFamily: family },
    Keychain: { contains: (k) => k in keychain, get: (k) => keychain[k], set: (k, v) => { keychain[k] = v; }, remove: (k) => { delete keychain[k]; } },
    Alert, Request, ListWidget: function () { return stack(); }, Color: Object.assign(function () {}, { white: () => ({}) }), Font: any(),
    UUID: { string: () => '11111111-2222-4333-8444-555555555555' }, URLScheme: { forRunningScript: () => 'scriptable:///run/CTRLpanel' },
    Script: { setWidget: (w) => { shown = w; }, complete: () => { completed = true; } }, UITable: any(), UITableRow: any(),
  };
  await new AsyncFunction(...Object.keys(globals), read('public/widgets/iphone.js'))(...Object.values(globals));
  assert.ok(completed);
  return { alerts, texts, sent, shown, keychain };
}
const connected = () => ({ 'ctrlpanel-widget-key': KEY });

test('iPhone: first run asks for the key, then saves an idea', async () => {
  const db = fixture();
  const r = await runIphone(db, { answers: [{ text: ` ${KEY} `, tap: 'Connect' }, { text: 'Phone idea @tomorrow', tap: 'Add' }] });
  assert.equal(r.keychain['ctrlpanel-widget-key'], KEY);
  const saved = db.tables.tasks.find((t) => t.title === 'Phone idea');
  assert.equal(saved.column_name, 'General'); assert.ok(saved.due_date);
  assert.equal('ctrlpanel-widget-draft' in r.keychain, false);
});

test('iPhone: several ideas in a row, into the list chosen on the widget', async () => {
  const db = fixture();
  let n = 0;
  const r = await runIphone(db, { keychain: connected(), parameter: 'Future', answers: [{ text: 'One', tap: 'Add and write another' }] });
  n = db.tables.tasks.filter((t) => t.title === 'One' && t.column_name === 'Future').length;
  assert.equal(n, 1); assert.equal(r.alerts.length, 2);
});

test('iPhone: a lost reply keeps the text, and trying again saves it once', async () => {
  const db = fixture();
  const first = await runIphone(db, { keychain: connected(), loseReply: true, answers: [{ text: 'Keep me', tap: 'Add' }] });
  assert.match(first.alerts.at(-1).title, /Not saved/);
  const second = await runIphone(db, { keychain: first.keychain, answers: [{ tap: 'Add' }] });
  assert.equal(second.alerts[0].fields[0], 'Keep me');
  assert.equal(db.tables.tasks.filter((t) => t.title === 'Keep me').length, 1);
});

test('iPhone: every widget size renders; offline shows the last list', async () => {
  const keychain = connected();
  for (const family of ['small', 'medium', 'large', 'accessoryRectangular', 'accessoryCircular']) {
    const r = await runIphone(fixture(), { keychain, family });
    assert.ok(r.shown);
    assert.equal(r.texts.some((t) => t.includes('Fix the garage light')), family !== 'accessoryCircular');
  }
  const off = await runIphone(fixture(), { keychain, family: 'medium', offline: true });
  assert.ok(off.texts.some((t) => t.includes('Renew passport')) && off.texts.some((t) => /No connection/.test(t)));
  const fresh = await runIphone(fixture(), { family: 'small' });
  assert.ok(fresh.texts.some((t) => /connect/.test(t)));
});

test('every device draws glass, and still has a solid look when transparency is off', () => {
  const windows = read('public/widgets/windows.cs'); const page = read('public/widget.html'); const mac = read('public/widgets/mac.swift');
  assert.match(windows, /EnableTransparency/); assert.match(windows, /HighContrast/);
  assert.match(page, /backdrop-filter:blur/); assert.match(page, /prefers-reduced-transparency/);
  assert.match(mac, /NSGlassEffectView/); assert.match(mac, /NSVisualEffectView/);
  const corner = (s, re) => Number(s.match(re)[1]); // the Mac's blur and the page inside it share one corner
  assert.equal(corner(mac, /glassBackground\(frame: frame, radius: (\d+)\)/), corner(page, /border-radius:(\d+)px;background:var\(--sheet\)/));
});

test('no widget file ships a real key, and Mac files keep Mac line endings', () => {
  for (const f of ['iphone.js', 'widget.js', 'windows.cs', 'install-windows.ps1', 'mac.swift', 'install-mac.sh']) assert.doesNotMatch(read(`public/widgets/${f}`), /ctpw_[a-f0-9]{48}/);
  assert.doesNotMatch(read('public/widgets/install-mac.sh'), /\r/);
  assert.match(read('.gitattributes'), /widgets\/\*\.sh text eol=lf/);
});
