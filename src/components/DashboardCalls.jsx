import { useEffect, useMemo, useState } from 'react';
import TodaysCalls, { useCallDay } from './TodaysCalls.jsx';
import { useWorkspace } from './WorkspaceProvider.jsx';
import { sheets } from '../lib/api.js';
import { compareCalls, sheetCalls } from '../lib/callQueue.js';
import { setCachedMeta, setCachedSheet } from '../lib/sheetsCache.js';

async function loadCalls(ids) {
  const workbooks = await Promise.allSettled(ids.map((id) => sheets.meta(id)));
  const tabs = workbooks.flatMap((result, index) => {
    if (result.status !== 'fulfilled') return [];
    const id = ids[index];
    setCachedMeta(id, result.value);
    return result.value.sheets.map(({ title }) => ({ id, tab: title }));
  });
  const results = await Promise.allSettled(tabs.map(async ({ id, tab }) => {
    const data = await sheets.values(id, tab);
    setCachedSheet(id, tab, data);
    return { id, tab, data };
  }));
  return {
    sheets: results.flatMap((result) => result.status === 'fulfilled' ? [result.value] : []),
    error: [...workbooks, ...results].find((result) => result.status === 'rejected')?.reason,
  };
}

export default function DashboardCalls() {
  const { crmBoards } = useWorkspace();
  const sourceKey = JSON.stringify([...new Set(crmBoards.rows.map((board) => board.spreadsheet_id).filter(Boolean))].sort());
  const [revision, setRevision] = useState(0);
  const [snapshot, setSnapshot] = useState(null);
  const today = useCallDay();
  const refresh = () => setRevision((value) => value + 1);

  useEffect(() => {
    const ids = JSON.parse(sourceKey);
    if (!ids.length) return;
    let active = true;
    loadCalls(ids).then((result) => {
      if (active) setSnapshot({ ...result, sourceKey, revision });
    });
    return () => { active = false; };
  }, [sourceKey, revision]);

  useEffect(() => {
    if (sourceKey === '[]') return;
    let refreshed = Date.now();
    const onFocus = () => {
      if (Date.now() - refreshed < 20_000) return;
      refreshed = Date.now();
      setRevision((value) => value + 1);
    };
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [sourceKey]);

  const current = snapshot?.sourceKey === sourceKey ? snapshot : null;
  const queues = useMemo(() => current?.sheets.flatMap((source) => {
    const rows = sheetCalls(source.data, today);
    return rows === null ? [] : [rows.map((lead) => ({
      ...lead, ...source, key: JSON.stringify([source.id, source.tab, lead.row.row]),
    }))];
  }) ?? [], [current, today]);
  const leads = useMemo(() => queues.flat().sort(compareCalls), [queues]);

  const save = (lead, data) => {
    setSnapshot((previous) => previous?.sourceKey === sourceKey ? {
      ...previous,
      sheets: previous.sheets.map((source) => source.id === lead.id && source.tab === lead.tab ? { ...source, data } : source),
    } : previous);
    refresh();
  };

  const error = current?.error?.message || crmBoards.error?.message;
  return (
    <TodaysCalls compact leads={leads} error={error}
      loading={!error && (crmBoards.loading || (sourceKey !== '[]' && (!current || (current.revision !== revision && !leads.length))))}
      onRefresh={() => { if (crmBoards.error) crmBoards.reload(); refresh(); }}
      onSaved={save} />
  );
}
