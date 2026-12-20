// Employee profiles only. Provider credentials and execution state never live in preferences.
export const EMPLOYEE_PROVIDERS = { codex: 'Codex', claude: 'Claude Code' };
export const EMPLOYEE_COLORS = ['#e11d48', '#3b82f6', '#10b981', '#f59e0b', '#8b5cf6'];
const ID = /^[a-f0-9-]{36}$/i;

export function employeeProfile(draft) {
  const name = String(draft.name || '').trim();
  if (!name || name.length > 60) throw new Error('Enter a name of up to 60 characters.');
  if (!Object.hasOwn(EMPLOYEE_PROVIDERS, draft.provider)) throw new Error('Choose Codex or Claude Code.');
  const role = String(draft.role || '').trim();
  const instructions = String(draft.instructions || '').trim();
  if (role.length > 160 || instructions.length > 8000) throw new Error('Keep the role under 160 characters and instructions under 8,000.');
  return { name, role, instructions, provider: draft.provider,
    color: EMPLOYEE_COLORS.includes(draft.color) ? draft.color : EMPLOYEE_COLORS[0] };
}

export function employeeProfiles(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return [];
  return Object.entries(value).flatMap(([id, profile]) => {
    if (!ID.test(id) || !profile || typeof profile !== 'object') return [];
    try { return [{ id, ...employeeProfile(profile) }]; } catch { return []; }
  });
}
