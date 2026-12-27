// Business workspaces (agency mode): shared, import-free rules used by the browser and the
// backend engine (backend/business.js). A business is a project with a `businesses` row; its
// contacts, deals, activities, automations, messages and reviews hang off business_id.

export const DEFAULT_STAGES = ['New lead', 'Contacted', 'Booked', 'Quoted', 'Won', 'Lost'];
export const WON = 'Won';
export const LOST = 'Lost';
export const STALE_DAYS = 7;
export const QUIET_HOURS = { start: 21, end: 8 }; // no SMS from 9 PM to 8 AM, business time
export const DAILY_CAPS = { email: 300, sms: 100 };

// Release gate. Credentials and saved automation settings must never enable delivery.
export const BUSINESS_OUTBOUND_ENABLED = false;
export const OUTBOUND_PAUSED = 'Email, texts, review requests and Google replies are paused pending verification.';
export function hasOutboundSteps(automation) {
  return Array.isArray(automation?.steps) && automation.steps.some(step =>
    ['send_email', 'send_sms', 'send_review_request'].includes(step?.type)
    || (step?.type === 'draft_review_reply' && Number(step.autoPostMin) > 0));
}

export const TRIGGERS = {
  form_submitted: 'A lead form is submitted',
  contact_created: 'A contact is added',
  deal_stage_changed: 'A deal moves to a stage',
  deal_won: 'A deal is won',
  deal_stale: `A deal sits in one stage for ${STALE_DAYS} days`,
  review_received: 'A Google review comes in',
  review_low_score: 'A customer rates you 1 to 3',
};

export const STEP_TYPES = {
  send_email: { label: 'Send email', icon: 'ti-mail' },
  send_sms: { label: 'Send text', icon: 'ti-message' },
  wait: { label: 'Wait', icon: 'ti-clock' },
  create_task: { label: 'Create task', icon: 'ti-checkbox' },
  move_stage: { label: 'Move deal', icon: 'ti-arrow-right' },
  add_tag: { label: 'Add tag', icon: 'ti-tag' },
  send_review_request: { label: 'Ask for a review', icon: 'ti-star' },
  draft_review_reply: { label: 'Draft review reply', icon: 'ti-sparkles' },
};

export const MERGE_FIELDS = ['contact.first_name', 'contact.name', 'business.name', 'business.phone', 'review_link'];

export const DEFAULT_FORM_FIELDS = [
  { key: 'name', label: 'Name', type: 'text', required: true },
  { key: 'email', label: 'Email', type: 'email', required: false },
  { key: 'phone', label: 'Phone', type: 'tel', required: false },
  { key: 'message', label: 'How can we help?', type: 'textarea', required: false },
];

/** The automations every new business starts with. Keys are stable so a template is applied once. */
export function starterAutomations() {
  return [
    {
      key: 'speed_to_lead', name: 'Speed to lead', enabled: true, trigger: { type: 'form_submitted' },
      steps: [
        { type: 'send_sms', body: 'Hi {{contact.first_name}}, thanks for reaching out to {{business.name}}. We got your message and will be in touch shortly.' },
        { type: 'send_email', subject: 'Thanks for contacting {{business.name}}', body: 'Hi {{contact.first_name}},\n\nThanks for getting in touch. We received your message and will reply shortly.\n\n{{business.name}}' },
        { type: 'create_task', title: 'Reply to {{contact.name}}', priority: 'High', dueInDays: 0 },
        { type: 'move_stage', stage: 'Contacted' },
      ],
    },
    {
      key: 'stale_deal', name: 'Stale deal check-in', enabled: true, trigger: { type: 'deal_stale' },
      steps: [{ type: 'create_task', title: 'Check in with {{contact.name}}', priority: 'Medium', dueInDays: 0 }],
    },
    {
      key: 'review_request', name: 'Review request', enabled: true, trigger: { type: 'deal_won' },
      steps: [
        { type: 'wait', hours: 2 },
        { type: 'send_review_request', body: 'Hi {{contact.first_name}}, thanks for choosing {{business.name}}! Would you take 30 seconds to rate us? {{review_link}}' },
      ],
    },
    {
      key: 'review_response', name: 'Review response', enabled: true, trigger: { type: 'review_received' },
      steps: [{ type: 'draft_review_reply', autoPostMin: 0 }],
    },
    {
      key: 'low_score', name: 'Unhappy customer follow-up', enabled: true, trigger: { type: 'review_low_score' },
      steps: [{ type: 'create_task', title: 'Call {{contact.name}} about their feedback', priority: 'Urgent', dueInDays: 0 }],
    },
    {
      key: 'welcome', name: 'New client welcome', enabled: false, trigger: { type: 'deal_won' },
      steps: [{ type: 'send_email', subject: 'Welcome to {{business.name}}', body: 'Hi {{contact.first_name}},\n\nThanks for choosing us. Here is what happens next:\n\n- \n\nReply to this email any time with questions.\n\n{{business.name}}' }],
    },
  ];
}

/** Setup tasks added to a new business's task list: only the ones its tabs need. */
export function setupTasks(name, tabs = ['crm', 'reviews', 'automations']) {
  const uses = (...ids) => ids.some((id) => tabs.includes(id));
  return [
    uses('crm', 'reviews', 'automations') && { title: `Add ${name}'s sending email and phone`, priority: 'High' },
    uses('reviews') && { title: `Paste ${name}'s Google review link`, priority: 'High' },
    uses('reviews') && { title: `Connect ${name}'s Google Business Profile`, priority: 'Medium' },
    uses('crm') && { title: `Put ${name}'s lead form on their website`, priority: 'Medium' },
    uses('automations') && { title: `Review ${name}'s automations and message wording`, priority: 'Low' },
  ].filter(Boolean);
}

export const firstName = (name) => String(name || '').trim().split(/\s+/)[0] || 'there';

/** Fills {{merge.fields}}. Unknown fields become empty so a typo never leaks braces to a customer. */
export function renderTemplate(text, { contact = {}, business = {}, links = {} } = {}) {
  const values = {
    'contact.first_name': firstName(contact.name),
    'contact.name': String(contact.name || '').trim() || 'this contact',
    'contact.email': contact.email || '',
    'contact.phone': contact.phone || '',
    'business.name': business.name || '',
    'business.phone': business.phone || '',
    'business.email': business.email || '',
    review_link: links.review || business.review_url || '',
    form_link: links.form || '',
  };
  return String(text || '').replace(/\{\{\s*([\w.]+)\s*\}\}/g, (_, key) => values[key] ?? '');
}

export const isEmail = (value) => /^[^\s@<>()]+@[^\s@<>()]+\.[^\s@<>()]{2,}$/.test(String(value || '').trim());

/** US-first E.164: 10 digits → +1…, 11 starting with 1 → +…, an explicit + is kept. Null when it can't be a phone. */
export function normalizePhone(value) {
  const raw = String(value || '').trim();
  if (!raw) return null;
  const digits = raw.replace(/\D/g, '');
  if (raw.startsWith('+') && digits.length >= 8 && digits.length <= 15) return `+${digits}`;
  if (digits.length === 10) return `+1${digits}`;
  if (digits.length === 11 && digits.startsWith('1')) return `+${digits}`;
  return null;
}

const ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789';
function randomString(length, alphabet) {
  const bytes = globalThis.crypto.getRandomValues(new Uint8Array(length));
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('');
}
export const newFormSlug = (name = '') => {
  const base = String(name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
  return `${base ? `${base}-` : ''}${randomString(8, ALPHABET)}`.slice(0, 64);
};
export const newReviewToken = () => randomString(32, `${ALPHABET}ABCDEFGHIJKLMNOPQRSTUVWXYZ_-`);

/** Validates a public form post against the form's fields. Needs a name and a way to reply. */
export function validateSubmission(fields, input = {}) {
  const list = Array.isArray(fields) && fields.length ? fields : DEFAULT_FORM_FIELDS;
  const values = {};
  const errors = {};
  for (const field of list) {
    const max = field.type === 'textarea' ? 4000 : 200;
    const value = typeof input[field.key] === 'string' ? input[field.key].trim().slice(0, max) : '';
    if (field.required && !value) errors[field.key] = `${field.label} is required.`;
    values[field.key] = value;
  }
  if (values.email && !isEmail(values.email)) errors.email = 'Enter a valid email.';
  if (values.phone && !normalizePhone(values.phone)) errors.phone = 'Enter a valid phone number.';
  if (!values.email && !values.phone) errors.contact = 'Add an email or phone so we can reply.';
  if (values.phone) values.phone = normalizePhone(values.phone) || values.phone;
  if (values.email) values.email = values.email.toLowerCase();
  return { ok: Object.keys(errors).length === 0, values, errors };
}

/** Does this automation react to the event? A stage trigger may name one stage. */
export function matchesTrigger(automation, event) {
  if (!automation?.enabled || automation.trigger?.type !== event.type) return false;
  if (event.type === 'deal_stage_changed' && automation.trigger.stage) return automation.trigger.stage === event.stage;
  return true;
}

export function waitMs(step) {
  const days = Number(step?.days) || 0;
  const hours = Number(step?.hours) || 0;
  const minutes = Number(step?.minutes) || 0;
  return Math.max(0, ((days * 24 + hours) * 60 + minutes) * 60000);
}

function zonedParts(date, timeZone) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
  }).formatToParts(date);
  const get = (type) => Number(parts.find((p) => p.type === type)?.value);
  return { year: get('year'), month: get('month'), day: get('day'), hour: get('hour'), minute: get('minute') };
}

/** Today's date (YYYY-MM-DD) in the business's time zone, plus `offset` days. */
export function businessDay(now, timeZone, offset = 0) {
  let tz = timeZone;
  try { new Intl.DateTimeFormat('en-US', { timeZone: tz }); } catch { tz = 'UTC'; }
  const { year, month, day } = zonedParts(new Date(now), tz);
  const d = new Date(Date.UTC(year, month - 1, day + (Number(offset) || 0)));
  return d.toISOString().slice(0, 10);
}

/** The first moment at or after `now` outside quiet hours, in the business's time zone. */
export function outsideQuietHours(now, timeZone, quiet = QUIET_HOURS) {
  let tz = timeZone;
  try { new Intl.DateTimeFormat('en-US', { timeZone: tz }); } catch { tz = 'UTC'; }
  let t = new Date(now);
  for (let i = 0; i < 48 * 4; i += 1) {
    const { hour } = zonedParts(t, tz);
    const quietNow = quiet.start > quiet.end ? hour >= quiet.start || hour < quiet.end : hour >= quiet.start && hour < quiet.end;
    if (!quietNow) return t;
    const { minute } = zonedParts(t, tz);
    t = new Date(t.getTime() + (15 - (minute % 15)) * 60000);
    t.setUTCSeconds(0, 0);
  }
  return t;
}

export const stagesOf = (business) => {
  const stages = business?.settings?.stages;
  return Array.isArray(stages) && stages.length >= 2 ? stages.filter((s) => typeof s === 'string' && s.trim()) : DEFAULT_STAGES;
};
export const isOpenStage = (stage) => stage !== WON && stage !== LOST;

/** Deals that sat in an open stage for STALE_DAYS or more. */
export function staleDeals(deals, now = Date.now(), days = STALE_DAYS) {
  const limit = new Date(now).getTime() - days * 86400000;
  return deals.filter((d) => isOpenStage(d.stage) && new Date(d.stage_changed_at || d.created_at).getTime() <= limit);
}

/**
 * Everything a business needs from the operator, highest priority first.
 * Items: { id, businessId, kind, priority, icon, title, detail, contactId?, dealId?, reviewId? }
 */
export function needsAttention({ businesses = [], contacts = [], deals = [], activities = [], reviews = [], messages = [], requests = [] }, now = Date.now()) {
  const items = [];
  const byId = new Map(businesses.map((b) => [b.id, b]));
  const contactName = new Map(contacts.map((c) => [c.id, c.name || c.email || c.phone || 'A contact']));
  const lastOut = new Map();
  for (const a of activities) {
    if (a.direction !== 'out' || !a.contact_id) continue;
    const t = new Date(a.at).getTime();
    if (t > (lastOut.get(a.contact_id) || 0)) lastOut.set(a.contact_id, t);
  }
  for (const d of deals) {
    if (!byId.has(d.business_id)) continue;
    if (d.stage === stagesOf(byId.get(d.business_id))[0] && !lastOut.has(d.contact_id)) {
      items.push({ id: `lead:${d.id}`, businessId: d.business_id, kind: 'lead', priority: 90, icon: 'ti-user-plus',
        title: `Reply to ${contactName.get(d.contact_id) || d.title || 'a new lead'}`, detail: d.source || 'New lead', contactId: d.contact_id, dealId: d.id });
    }
  }
  for (const r of reviews) {
    if (!byId.has(r.business_id) || r.reply_status === 'posted' || r.reply) continue;
    items.push({ id: `review:${r.id}`, businessId: r.business_id, kind: 'review', priority: r.rating && r.rating <= 3 ? 95 : 60,
      icon: 'ti-star', title: `${r.rating ? `${r.rating}★ ` : ''}review from ${r.author || 'a customer'}`,
      detail: r.reply_status === 'drafted' ? 'Draft ready' : 'Needs a reply', reviewId: r.id });
  }
  for (const q of requests) {
    if (!byId.has(q.business_id) || !q.score || q.score > 3 || !q.feedback) continue;
    items.push({ id: `feedback:${q.id}`, businessId: q.business_id, kind: 'feedback', priority: 85, icon: 'ti-mood-sad',
      title: `${q.score}★ feedback from ${contactName.get(q.contact_id) || 'a customer'}`, detail: q.feedback.slice(0, 80), contactId: q.contact_id });
  }
  for (const m of messages) {
    if (!byId.has(m.business_id) || (m.status !== 'failed' && m.status !== 'skipped')) continue;
    if (new Date(m.created_at).getTime() < new Date(now).getTime() - 3 * 86400000) continue;
    items.push({ id: `message:${m.id}`, businessId: m.business_id, kind: 'message', priority: 50, icon: 'ti-alert-triangle',
      title: `${m.channel === 'sms' ? 'Text' : 'Email'} to ${contactName.get(m.contact_id) || m.to_address} not sent`, detail: m.error || m.status, contactId: m.contact_id });
  }
  for (const d of staleDeals(deals.filter((x) => byId.has(x.business_id)), now)) {
    items.push({ id: `stale:${d.id}`, businessId: d.business_id, kind: 'stale', priority: 30, icon: 'ti-hourglass',
      title: `${contactName.get(d.contact_id) || d.title || 'A deal'} is stuck in ${d.stage}`, detail: `${Math.floor((new Date(now) - new Date(d.stage_changed_at || d.created_at)) / 86400000)} days`, contactId: d.contact_id, dealId: d.id });
  }
  return items.sort((a, b) => b.priority - a.priority);
}

/** Headline numbers for one business (or all, when businessId is omitted), over the last `days`. */
export function businessStats({ deals = [], reviews = [], requests = [], activities = [] }, { businessId, now = Date.now(), days = 30 } = {}) {
  const since = new Date(now).getTime() - days * 86400000;
  const mine = (row) => !businessId || row.business_id === businessId;
  const recent = (iso) => iso && new Date(iso).getTime() >= since;
  const d = deals.filter(mine);
  const r = reviews.filter(mine);
  const rated = r.filter((x) => x.rating);
  const q = requests.filter(mine).filter((x) => recent(x.sent_at || x.created_at));
  return {
    leads: d.filter((x) => recent(x.created_at)).length,
    open: d.filter((x) => isOpenStage(x.stage)).length,
    pipeline: d.filter((x) => isOpenStage(x.stage)).reduce((sum, x) => sum + (Number(x.value) || 0), 0),
    won: d.filter((x) => x.stage === WON && recent(x.won_at)).reduce((sum, x) => sum + (Number(x.value) || 0), 0),
    rating: rated.length ? Math.round((rated.reduce((s, x) => s + x.rating, 0) / rated.length) * 10) / 10 : null,
    reviews: r.length,
    unanswered: r.filter((x) => x.reply_status !== 'posted' && !x.reply).length,
    requested: q.length,
    clicked: q.filter((x) => x.clicked_at).length,
    touches: activities.filter(mine).filter((x) => recent(x.at) && x.direction === 'out').length,
  };
}

export const money = (value) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(Number(value) || 0);
