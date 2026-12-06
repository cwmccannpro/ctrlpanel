import { cellLink, rowSignature } from './sheetsTable.js';

export const CALL_OUTCOMES = [
  { label: 'No answer', days: 1, step: 'Call again' },
  { label: 'Voicemail', days: 2, step: 'Follow up on voicemail' },
  { label: 'Booked', days: 7, step: 'Check in on booking' },
  { label: 'Not interested', days: null, step: 'No further follow-up' },
];

const fields = {
  lead: ['lead', 'lead name', 'prospect', 'prospect name', 'contact name', 'contact', 'full name', 'name', 'business name', 'company name', 'business', 'company', 'organization'],
  phone: ['phone', 'phone number', 'telephone', 'mobile', 'mobile number', 'cell phone', 'contact phone', 'business phone', 'business phone number', 'direct phone', 'work phone', 'tel'],
  last: ['last touch', 'last touch date', 'last contacted', 'last contact date', 'last contact', 'last call date', 'last follow up', 'last activity'],
  due: ['next follow up date', 'next follow up', 'follow up date', 'followup date', 'next call date', 'next contact date', 'next touch date', 'next action date', 'follow up due', 'due date', 'next contact', 'next touch', 'follow up', 'followup'],
  step: ['next step', 'next action', 'follow up action'],
  outcome: ['call outcome', 'last call outcome', 'call result', 'call disposition', 'last outcome', 'outcome'],
  status: ['status', 'lead status', 'stage', 'pipeline stage'],
  optOut: ['do not contact', 'do not call', 'dnc', 'opted out'],
  priority: ['priority', 'lead priority', 'lead temperature', 'lead temp', 'temperature'],
};
const writeHeaders = { outcome: 'Call outcome', last: 'Last touch', due: 'Next follow-up date', step: 'Next step' };
const closed = /^(?:closed(?: won| lost)?|won|lost|converted|archived|inactive|unqualified|do not (?:call|contact)|dnc|not interested|completed?)$/;
const ranks = ['urgent critical p0', 'high hot p1', 'medium warm p2', 'low cold p3'].map((group) => group.split(' '));
const normalize = (value = '') => value.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const formatter = new Intl.DateTimeFormat('en', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' });

export function callDay(now = new Date()) {
  const { year, month, day } = Object.fromEntries(formatter.formatToParts(now).map(({ type, value }) => [type, value]));
  return `${year}-${month}-${day}`;
}

function dateKey(value) {
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:$|[ T])/.exec(value);
  const us = /^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})(?:$|[ ,])/.exec(value);
  if (!iso && !us) return '';
  const [, year, month, day] = iso || [null, us[3].length === 2 ? `20${us[3]}` : us[3], us[1], us[2]];
  const key = `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
  const date = new Date(`${key}T00:00:00Z`);
  return Number.isFinite(+date) && date.toISOString().slice(0, 10) === key ? key : '';
}

export function callColumns(headers) {
  const normalized = headers.map(normalize);
  return Object.fromEntries(Object.entries(fields).map(([key, aliases]) => [
    key, aliases.map((alias) => normalized.indexOf(alias)).find((index) => index >= 0) ?? -1,
  ]));
}

export function callLead(row, columns, today) {
  const get = (field) => row.cells[columns[field]]?.trim() || '';
  const name = get('lead');
  const phone = get('phone');
  const link = cellLink(phone);
  if (!name || link?.kind !== 'phone' || /^(true|yes|1|x|checked)$/i.test(get('optOut'))
    || closed.test(normalize(get('status'))) || closed.test(normalize(get('outcome')))) return null;
  const due = dateKey(get('due'));
  const last = dateKey(get('last'));
  if ((get('due') && !due) || due > today || last >= today) return null;
  const rank = ranks.findIndex((group) => group.includes(normalize(get('priority'))));
  return {
    row, name, phone, href: link.href, last, lastTouch: get('last'), due,
    nextStep: get('step') || (due ? 'Call to follow up' : 'Call lead'),
    rank: rank < 0 ? ranks.length : rank,
  };
}

export function compareCalls(a, b) {
  return Number(!a.due) - Number(!b.due)
    || a.rank - b.rank || a.due.localeCompare(b.due)
    || a.last.localeCompare(b.last) || a.name.localeCompare(b.name);
}

export function sheetCalls(data, today = callDay()) {
  const columns = callColumns(data.headers);
  if (columns.lead < 0 || columns.phone < 0) return null;
  return data.rows.map((row) => callLead(row, columns, today)).filter(Boolean).sort(compareCalls);
}

export async function callRowVersion(headers, row) {
  const bytes = new TextEncoder().encode(rowSignature([headers, row.cells]));
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export function callWrite(headers, outcome, today) {
  const rule = CALL_OUTCOMES.find(({ label }) => label === outcome);
  if (!rule) return null;
  const due = rule.days === null ? '' : new Date(Date.parse(today) + rule.days * 86400000).toISOString().slice(0, 10);
  const columns = callColumns(headers);
  const values = { outcome, last: today, due, step: rule.step };
  const additions = [];
  const cells = Object.entries(values).map(([key, value]) => {
    let col = columns[key];
    if (col < 0) {
      col = headers.length + additions.length;
      additions.push({ col, value: writeHeaders[key] });
    }
    return { col, value, date: key === 'last' || key === 'due' };
  });
  return { due, additions, cells };
}

export function withCallOutcome(data, rowNumber, { additions, cells }) {
  const headers = [...data.headers, ...additions.map(({ value }) => value)];
  const rows = data.rows.map((row) => {
    if (row.row !== rowNumber && !additions.length) return row;
    const updated = Array.from({ length: headers.length }, (_, index) => row.cells[index] ?? '');
    if (row.row === rowNumber) for (const { col, value } of cells) updated[col] = value;
    return { ...row, cells: updated };
  });
  return { ...data, headers, rows };
}
