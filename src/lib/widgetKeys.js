import { insert, remove } from './supabase.js';
import { notifyDataChanged } from './useData.js';

// Widget keys share the api_keys table with nutrition keys; the prefix tells them apart,
// and each API refuses the other's.
export const isWidgetKey = (row) => String(row?.key_prefix || '').startsWith('ctpw_');

export async function createWidgetKey(name) {
  const hex = (buffer) => Array.from(new Uint8Array(buffer), (b) => b.toString(16).padStart(2, '0')).join('');
  const raw = `ctpw_${hex(crypto.getRandomValues(new Uint8Array(24)))}`;
  const hash = hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(raw)));
  const { data, error } = await insert('api_keys', [{ name: name.trim().slice(0, 100) || 'Widget', key_prefix: raw.slice(0, 12), key_hash: hash }]);
  if (error || !data?.[0]?.id) throw new Error(error?.message || 'The key wasn’t created. Try again.');
  notifyDataChanged('api_keys');
  return raw;
}

export async function revokeWidgetKey(id) {
  const { error } = await remove('api_keys', id);
  if (error) throw new Error(error.message || 'The key wasn’t revoked. Try again.');
  notifyDataChanged('api_keys');
}
