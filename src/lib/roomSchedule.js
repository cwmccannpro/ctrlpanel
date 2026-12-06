import { validateRoomCommand } from './roomControl.js';

export const ROOM_PRESETS = [
  { id: 'day', name: 'Day Mode', color: '#ffffff', steps: 4 },
  { id: 'work', name: 'Work Mode', color: '#a020ff', steps: 3 },
  { id: 'party', name: 'Party Mode', color: '#ff0000', steps: 3 },
  { id: 'night', name: 'Night Mode', color: null, steps: 1 },
  { id: 'relax', name: 'Relax Mode', color: '#ffbf80', steps: 4 },
];

export const ROOM_TIME_ZONES = {
  'America/New_York': 'Eastern time',
  'America/Chicago': 'Central time',
  'America/Denver': 'Mountain time',
  'America/Phoenix': 'Arizona time',
  'America/Los_Angeles': 'Pacific time',
  'America/Anchorage': 'Alaska time',
  'Pacific/Honolulu': 'Hawaii time',
  UTC: 'UTC',
};

export const ROOM_SCHEDULE_LIMIT = 24;
export const ROOM_DAYS = [
  { id: 1, name: 'Mon' }, { id: 2, name: 'Tue' }, { id: 3, name: 'Wed' },
  { id: 4, name: 'Thu' }, { id: 5, name: 'Fri' }, { id: 6, name: 'Sat' }, { id: 0, name: 'Sun' },
];

export function roomActionName(action) {
  switch (action.kind) {
    case 'preset': return ROOM_PRESETS.find(preset => preset.id === action.preset)?.name || 'Preset';
    case 'on': return 'Turn on';
    case 'off': return 'Turn off';
    case 'brightness': return `Brightness ${action.brightness}%`;
    case 'color': return `${action.color.toUpperCase()} at ${action.brightness}%`;
    case 'white': return `${action.temperature} K at ${action.brightness}%`;
    default: return 'Light change';
  }
}

export function formatRoomTime(time) {
  const [hours, minutes] = time.split(':').map(Number);
  return `${hours % 12 || 12}:${String(minutes).padStart(2, '0')} ${hours < 12 ? 'AM' : 'PM'}`;
}

function validateAction(action, devices) {
  switch (action?.kind) {
    case 'preset': {
      const preset = ROOM_PRESETS.find(item => item.id === action.preset);
      if (!preset) throw new Error('Choose a room preset.');
      return [{ kind: 'preset', preset: preset.id }, preset.steps];
    }
    case 'on': return [{ kind: 'on' }, 1];
    case 'off': return [{ kind: 'off' }, 1];
    case 'brightness':
    case 'color':
    case 'white': {
      const { kind, brightness } = action;
      validateRoomCommand({ target: 'all', patch: { brightness } }, devices);
      if (kind === 'brightness') return [{ kind, brightness }, 2];
      if (kind === 'color') {
        const { patch } = validateRoomCommand({ target: 'all', patch: { color: action.color } }, devices);
        return [{ kind, brightness, color: patch.color }, 3];
      }
      if (devices.some(device => !device.cct)) throw new Error('White temperature requires white-capable lights.');
      validateRoomCommand({ target: 'all', patch: { temperature: action.temperature } }, devices);
      return [{ kind, brightness, temperature: action.temperature }, 3];
    }
    default: throw new Error('Choose a light action.');
  }
}

export function validateRoomSchedule(input, devices) {
  const { enabled, timeZone, rules, revision } = input;
  if (typeof enabled !== 'boolean' || !Object.hasOwn(ROOM_TIME_ZONES, timeZone) ||
      !Number.isInteger(revision) || revision < 0 || revision >= 2147483647) {
    throw new Error('Invalid schedule settings.');
  }
  if (!Array.isArray(rules) || rules.length > ROOM_SCHEDULE_LIMIT) {
    throw new Error(`Use up to ${ROOM_SCHEDULE_LIMIT} schedule rules.`);
  }
  const slots = new Map();
  const ids = new Set();
  const normalized = rules.map(rule => {
    if (typeof rule?.id !== 'string' || !/^[a-z0-9-]{1,40}$/i.test(rule.id) || ids.has(rule.id) ||
        typeof rule.enabled !== 'boolean' || typeof rule.time !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(rule.time)) {
      throw new Error('Each rule needs a valid time.');
    }
    ids.add(rule.id);
    if (!Array.isArray(rule.days) || !rule.days.length || rule.days.length > 7 ||
        rule.days.some(day => !Number.isInteger(day) || day < 0 || day > 6)) {
      throw new Error('Choose at least one repeat day.');
    }
    const days = [...new Set(rule.days)].sort((a, b) => a - b);
    if (!Array.isArray(rule.targets) || !rule.targets.length || rule.targets.length > 16 ||
        (rule.targets.includes('all') && rule.targets.length !== 1) ||
        rule.targets.some(target => target !== 'all' && !devices.some(device => device.id === target))) {
      throw new Error('Choose one or more configured lights.');
    }
    const targets = [...new Set(rule.targets)];
    const selected = targets[0] === 'all' ? devices : devices.filter(device => targets.includes(device.id));
    if (!selected.length) throw new Error('No lights are configured.');
    const [action, steps] = validateAction(rule.action, selected);
    if (rule.enabled) for (const day of days) {
      const key = `${day}:${rule.time}`;
      const slot = slots.get(key) || { steps: 0, devices: new Set() };
      if (selected.some(device => slot.devices.has(device.id))) {
        throw new Error(`A light has two rules at ${formatRoomTime(rule.time)} on the same day.`);
      }
      slot.steps += steps;
      if (slot.steps > 8) throw new Error(`Move some changes away from ${formatRoomTime(rule.time)} so the desktop can send them.`);
      for (const device of selected) slot.devices.add(device.id);
      slots.set(key, slot);
    }
    return { id: rule.id, enabled: rule.enabled, time: rule.time, days, targets, action };
  });
  return { enabled, timeZone, revision, rules: normalized };
}

export function nextRoomRule(schedule, now = Date.now()) {
  if (!schedule?.enabled || !schedule.rules.some(rule => rule.enabled)) return null;
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: schedule.timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  });
  const wallTime = time => {
    const parts = Object.fromEntries(formatter.formatToParts(time).map(part => [part.type, Number(part.value)]));
    return Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute);
  };
  const minute = 60_000;
  const day = 1440 * minute;
  const today = Math.floor(wallTime(now) / day) * day;
  const rules = schedule.rules.filter(rule => rule.enabled).sort((a, b) => a.time.localeCompare(b.time));
  // Two weeks include the following occurrence of a weekly rule skipped by a DST jump.
  for (let offset = 0; offset <= 14; offset++) {
    const date = today + offset * day;
    const weekday = new Date(date).getUTCDay();
    const offsets = new Set([wallTime(date - day) - (date - day), wallTime(date + day) - (date + day)]);
    for (const rule of rules) {
      if (!rule.days.includes(weekday)) continue;
      const [hour, minutes] = rule.time.split(':').map(Number);
      const wall = date + (hour * 60 + minutes) * minute;
      // Match Postgres: skip nonexistent times and choose the standard-time occurrence of a repeated minute.
      const at = Math.max(...[...offsets].map(delta => wall - delta).filter(time => wallTime(time) === wall));
      if (at > now) return { rule, at, isToday: offset === 0, isTomorrow: offset === 1 };
    }
  }
  return null;
}
