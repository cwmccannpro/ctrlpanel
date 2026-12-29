// ============================================================
// CTRLpanel — Supabase client + auth + data access
// ALL database/auth calls go through this module (AGENTS.md rule #5).
// Tables are scoped per-user by RLS; user_id defaults to auth.uid() in the DB,
// so inserts don't need to pass it explicitly.
// ============================================================
import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const isConfigured = Boolean(url && anonKey);

export const supabase = isConfigured ? createClient(url, anonKey) : null;

/* ---------------- Auth ---------------- */

export async function signUp({ email, password, fullName }) {
  if (!supabase) return { data: null, error: { message: 'Supabase is not configured.' } };
  return supabase.auth.signUp({
    email,
    password,
    options: { data: { full_name: fullName, velvet_setup: true }, emailRedirectTo: new URL("/welcome", window.location.origin).href },
  });
}

export async function googleAccountAvailable(signal) {
  if (!isConfigured) return false;
  const response = await fetch(new URL('/auth/v1/settings', url), { headers: { apikey: anonKey }, signal });
  return response.ok && (await response.json()).external?.google === true;
}

export async function signInWithGoogle(destination) {
  const target = new URL(destination || '/', window.location.origin);
  const redirectTo = target.origin === window.location.origin ? target.href : window.location.origin;
  const { error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo } });
  if (error) throw error;
}

export async function signIn({ email, password }) {
  if (!supabase) return { data: null, error: { message: 'Supabase is not configured.' } };
  return supabase.auth.signInWithPassword({ email, password });
}

export async function insertScheduledTask(row, start) {
  const {data,error} = await supabase.rpc('capture_scheduled_task', {
    task_title:row.title,task_priority:row.priority,task_day:row.due_date,board:row.board_id,
    list_name:row.column_name,venture:row.project_id || null,starts_at:start,
  });
  return {data:data ? [Array.isArray(data) ? data[0] : data] : [],error};
}

export async function signOut() {
  if (!supabase) return;
  return supabase.auth.signOut();
}

export async function getSession() {
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  return data.session;
}

export function onAuthChange(cb) {
  if (!supabase) return { unsubscribe: () => {} };
  const { data } = supabase.auth.onAuthStateChange((_event, session) => cb(session));
  return data.subscription;
}

/* ---------------- Profile + settings ---------------- */

export async function getProfile(userId) {
  if (!supabase) return null;
  const { data } = await supabase.from('profiles').select('*').eq('id', userId).single();
  return data;
}

export async function getUserSettings(userId) {
  if (!supabase) return null;
  const { data } = await supabase.from('user_settings').select('*').eq('user_id', userId).single();
  return data;
}

export async function saveProfile(userId, patch) {
  if (!supabase) return { error: { message: 'Supabase is not configured.' } };
  return supabase.from('profiles').update(patch).eq('id', userId).select();
}

export async function saveUserSettings(userId, patch) {
  if (!supabase) throw new Error('Supabase is not configured.');
  const result = await supabase
    .from('user_settings')
    .upsert({ user_id: userId, ...patch, updated_at: new Date().toISOString() })
    .select();
  if (result.error) throw new Error(result.error.message);
  return result;
}

// Atomically merges a named section within user_settings.ui_preferences.
// The database function uses auth.uid(), so one page cannot overwrite another
// page's preference section and RLS remains the source of user isolation.
export async function saveUiPreferences(section, patch) {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { data, error } = await supabase.rpc('merge_ui_preferences', {
    section_key: section,
    patch,
  });
  if (error) throw new Error(error.message);
  return data;
}

/* ---------------- Generic CRUD (RLS-scoped) ---------------- */

/** changes: { field: { from, to } }. Fails with code 40001 when a field changed elsewhere since `from`. */
export async function saveContextPage(scope, projectId, changes) {
  if (!supabase) return { data: null, error: new Error('Supabase is not configured.') };
  return supabase.rpc('save_context_page', { p_scope: scope, p_project: projectId || null, p_changes: changes });
}

export async function insert(table, rows) {
  if (!supabase) return { data: null, error: { message: 'supabase-not-configured' } };
  return supabase.from(table).insert(rows).select();
}

export async function update(table, id, patch) {
  if (!supabase) return { data: null, error: { message: 'supabase-not-configured' } };
  return supabase.from(table).update(patch).eq('id', id).select();
}

export async function linkProjectCrm(projectId, boardId) {
  if (!supabase) return { data: null, error: { message: 'Supabase is not configured.' } };
  return supabase.from('projects').update({ crm_board_id: boardId }).eq('id', projectId).is('crm_board_id', null).select('id');
}

export async function remove(table, id) {
  if (!supabase) return { data: null, error: { message: 'supabase-not-configured' } };
  return supabase.from(table).delete().eq('id', id);
}

export async function updateTodoColumns(boardId, expected, columns, previous = null, target = null) {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { error } = await supabase.rpc('update_todo_columns', {
    p_board_id: boardId,
    p_expected: expected,
    p_columns: columns,
    p_previous_name: previous,
    p_target_name: target,
  });
  if (error) throw new Error(error.code === 'PGRST202'
    ? 'Apply the Project To Do columns schema update before editing columns.'
    : error.message);
}

/* ---------------- Storage ---------------- */

// Short-lived signed URL for a private object (bucket RLS scopes it to the
// owner's folder).
export async function signedUrl(bucket, path, expiresIn = 3600, options) {
  if (!supabase) return null;
  const { data, error } = await supabase.storage.from(bucket).createSignedUrl(path, expiresIn, options);
  if (error) return null;
  return data?.signedUrl || null;
}

export async function removeStorage(bucket, paths) {
  if (!supabase) return { error: { message: 'supabase-not-configured' } };
  return supabase.storage.from(bucket).remove(Array.isArray(paths) ? paths : [paths]);
}

/**
 * Flexible read used by the Master Controller's query tool. RLS still scopes
 * every result to the current user. `search` runs a case-insensitive OR across
 * `searchColumns`; `filters` are exact-match equals.
 */
export async function queryTable(
  table,
  { search, searchColumns = [], filters = {}, order, ascending = false, limit = 50, select = '*' } = {}
) {
  if (!supabase) return { data: [], error: { message: 'supabase-not-configured' } };
  let q = supabase.from(table).select(select);
  for (const [k, v] of Object.entries(filters)) {
    if (v !== undefined && v !== null && v !== '') q = q.eq(k, v);
  }
  if (search && searchColumns.length) {
    q = q.or(searchColumns.map((c) => `${c}.ilike.%${search}%`).join(','));
  }
  if (order) q = q.order(order, { ascending });
  return q.limit(limit);
}
