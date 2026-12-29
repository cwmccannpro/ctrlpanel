// Sample data and rules for the public landing page. The demos run the app's own logic (capture syntax,
// next free slot, workflow steps), so what a visitor tries behaves like the real thing. Nothing is saved or sent.
import { formatDue, parseCapture } from './commandPalette.js';
import {
  BUSINESS_OUTBOUND_ENABLED, STEP_TYPES, TRIGGERS, hasOutboundSteps, renderTemplate, starterAutomations,
} from './business.js';
import { DEFAULT_MINS, edgesOnDay, findFreeSlot, snapToSlot, tintFor } from './taskBlocks.js';

export const HOURS = { start: 8, end: 18 };
const LO = HOURS.start * 60;
const HI = HOURS.end * 60;
export const SPAN = HI - LO;

export const BUSINESS = { name: 'Northside Plumbing' };
export const LEAD = { name: 'Dana Reyes', email: 'dana@example.com', phone: '(555) 010-4417' };

/* ---- Today: calendar, quick send and inbox ---- */
const at = (day, minutes) => new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, minutes);
export const minuteOf = (iso) => { const d = new Date(iso); return d.getHours() * 60 + d.getMinutes(); };

export function sampleEvents(day) {
  return [
    ['Team call', 540, 30, 'Work'],
    ['Site visit, Oak Street', 630, 90, 'Work'],
    ['Lunch with Sam', 750, 60, 'Personal'],
    ['Film two shorts', 900, 60, 'Studio'],
    ['Gym', 1020, 60, 'Personal'],
  ].map(([title, start, mins, calendar], i) => ({
    id: `event-${i}`, title, calendar, all_day: false,
    starts_at: at(day, start).toISOString(), ends_at: at(day, start + mins).toISOString(),
  }));
}

export const MESSAGES = [
  { id: 'dana', from: LEAD.name, via: 'Instagram', icon: 'ti-brand-instagram', time: '9:12 AM', subject: 'Leaking kitchen sink', text: 'I filled in your form too. Can you look at it this week?' },
  { id: 'marcus', from: 'Marcus Lee', via: 'Gmail', icon: 'ti-brand-gmail', time: '8:47 AM', subject: 'Water heater quote', text: 'Could you send the updated price before Friday?' },
  { id: 'priya', from: 'Priya Shah', via: 'Text message', icon: 'ti-message', time: '8:30 AM', subject: 'Gate code for Oak Street', text: 'It changed. Call me and I will read it to you.' },
  { id: 'leo', from: 'Leo Ortiz', via: 'Messenger', icon: 'ti-brand-messenger', time: 'Yesterday', subject: 'Open on Saturday?', text: 'My sister needs a plumber too.' },
  { id: 'supply', from: 'Harbor Supply', via: 'Outlook', icon: 'ti-mail', time: 'Yesterday', subject: 'Copper fittings are in', text: 'Your order is ready to pick up.' },
];
export const EXAMPLES = ['Send Marcus the quote !high', 'Call the dentist @fri', 'Order copper fittings @tomorrow !low'];

/** A typed line as a task, using the same @date and !priority words as the app. Null when there is no title. */
export function readTask(text, now = new Date()) {
  const { title, priority, due } = parseCapture(text, now);
  if (!title) return null;
  const label = formatDue(due, now);
  return { title, priority: priority || 'Medium', due: label, today: !due || label === 'Today' };
}
/** The Task button in the inbox names a task this way. */
export const replyTitle = (message) => `Reply to ${message.from}: ${message.subject}`;

export const asItem = (task) => ({
  id: task.id, task_id: task.id, title: task.title, all_day: false, color: tintFor(task.priority),
  starts_at: task.start, ends_at: new Date(Date.parse(task.start) + task.mins * 60000).toISOString(),
});
const items = (day, tasks) => [...sampleEvents(day), ...tasks.filter((t) => t.start).map(asItem)];

/** The next gap after the sample "now" (9:30 AM), or null when the day is full. */
export function nextSlot(tasks, id, day) {
  const slot = findFreeSlot({
    items: items(day, tasks), from: at(day, 570), mins: DEFAULT_MINS, days: 1, lo: LO, hi: HI, skipTaskId: id,
  });
  return slot ? slot.toISOString() : null;
}
/** Where a dragged task lands: 15-minute steps, pulled to the edge of a neighbour. */
export function dropSlot(tasks, id, day, rawMin) {
  const edges = edgesOnDay(items(day, tasks), day, { skipTaskId: id });
  return at(day, snapToSlot({ rawMin, mins: DEFAULT_MINS, edges, lo: LO, hi: HI }).start).toISOString();
}
export const nudge = (iso, by, day) => at(day, Math.min(HI - DEFAULT_MINS, Math.max(LO, minuteOf(iso) + by))).toISOString();
export const newTask = (fields) => ({ mins: DEFAULT_MINS, start: null, done: false, priority: 'Medium', due: '', today: true, ...fields });

export const clock = (minutes) => {
  const h = Math.floor(minutes / 60);
  return `${h % 12 || 12}:${String(minutes % 60).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
};

/* ---- Pipeline ---- */
export const PIPELINE = [
  { stage: 'New lead', text: 'Dana fills in your lead form, or you press Lead on the message. Either way a contact and a deal appear here.' },
  { stage: 'Contacted', text: 'You reply, and the deal moves on. A workflow can move it for you, so the board is never behind.' },
  { stage: 'Booked', text: 'Set the next step and its date on the deal. When that day comes, it shows up as a card in Today.' },
  { stage: 'Quoted', text: 'Add the proposal and share its private link. The deal shows when Dana opens it and when it is signed.' },
  { stage: 'Won', text: 'The deal counts toward your numbers, and winning it can start the next workflow.' },
];

/* ---- Automations ---- */
// Not a starter: an example of one a visitor could build from the same triggers and steps.
const QUOTE_FOLLOW_UP = {
  key: 'quote_follow_up', name: 'Quote follow-up', trigger: { type: 'deal_stage_changed', stage: 'Quoted' },
  steps: [
    { type: 'wait', days: 3 },
    { type: 'create_task', title: 'Follow up on the quote for {{contact.name}}', priority: 'High', dueInDays: 0 },
    { type: 'wait', days: 4 },
    { type: 'create_task', title: 'Last check-in with {{contact.name}}', priority: 'Medium', dueInDays: 0 },
  ],
};
const ORDER = ['speed_to_lead', 'quote_follow_up', 'stale_deal', 'review_request', 'review_response', 'low_score'];
const waited = (step) => (step.days || 0) * 24 + (step.hours || 0);
const after = (hours) => (!hours ? 'Right away' : hours % 24 ? `${hours} hours later` : `Day ${hours / 24}`);

/** The workflows as the page shows them: waits become the time on the step that follows. */
export function workflows() {
  const all = [...starterAutomations(), QUOTE_FOLLOW_UP];
  const fill = (text) => renderTemplate(text, { contact: LEAD, business: BUSINESS, links: { review: '[review link]' } });
  return ORDER.map((key) => all.find((a) => a.key === key)).map((automation) => {
    let hours = 0;
    const steps = [];
    for (const step of automation.steps) {
      if (step.type === 'wait') { hours += waited(step); continue; }
      steps.push({
        type: step.type, ...STEP_TYPES[step.type], when: after(hours),
        title: fill(step.title || step.subject), body: fill(step.body), stage: step.stage, priority: step.priority,
      });
    }
    const stage = automation.trigger.stage;
    return {
      key: automation.key, name: automation.name, steps,
      trigger: stage ? `A deal moves to ${stage}` : TRIGGERS[automation.trigger.type],
      paused: !BUSINESS_OUTBOUND_ENABLED && hasOutboundSteps(automation),
    };
  });
}

/* ---- One sample set of deals, shared by the Business tour and the pipeline ---- */
export const DEALS = [
  { name: LEAD.name, job: 'Leaking kitchen sink', value: 340, stage: 0 },
  { name: 'Leo Ortiz', job: 'Saturday call-out', value: 0, stage: 0 },
  { name: 'Priya Shah', job: 'Oak Street visit', value: 620, stage: 2 },
  { name: 'Marcus Lee', job: 'Water heater', value: 2400, stage: 3 },
  { name: 'Tom Becker', job: 'Boiler service', value: 980, stage: 4 },
];
