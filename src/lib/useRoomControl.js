import { useCallback, useEffect, useRef, useState } from 'react';
import { authApi } from './api.js';
import { appendRoomChange, roomOnline, ROOM_COMMAND_TTL } from './roomControl.js';

const pendingStatus = new Set(['queued', 'sending']);

export function useRoomControl() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [pending, setPending] = useState([]);
  const [sendError, setSendError] = useState('');
  const [now, setNow] = useState(Date.now);
  const hasPending = pending.length > 0;
  const mounted = useRef(true), reading = useRef(null), latest = useRef(null);
  const waiting = useRef([]), sending = useRef(null);
  const publishPending = useCallback(() => {
    if (mounted.current) setPending(sending.current ? [sending.current, ...waiting.current] : waiting.current);
  }, []);
  const refresh = useCallback(async () => {
    if (!reading.current) reading.current = authApi.get('/room/status').then(next => {
      if (!mounted.current) return;
      // A schedule save can finish while this status read is in flight.
      if (latest.current?.schedule?.revision > next.schedule?.revision) next.schedule = latest.current.schedule;
      latest.current = next;
      setData(next);
      setError('');
      setNow(Date.now());
    }).catch(e => {
      if (mounted.current) setError(e.message);
    }).finally(() => { reading.current = null; });
    return reading.current;
  }, []);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  useEffect(() => {
    refresh();
    const tick = () => { if (!document.hidden) { setNow(Date.now()); refresh(); } };
    const timer = setInterval(tick, hasPending ? 1200 : 3000);
    document.addEventListener('visibilitychange', tick);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', tick); };
  }, [refresh, hasPending]);

  const pump = useCallback(async () => {
    if (!mounted.current || sending.current || !waiting.current.length) return;
    const job = waiting.current[0];
    waiting.current = waiting.current.slice(1);
    sending.current = job;
    publishPending();
    try {
      const response = job.patch
        ? await authApi.post('/room/command', { target: job.target, patch: job.patch })
        : await authApi.post('/room/preset', { preset: job.preset });
      job.ids = response.ids || (response.id ? [response.id] : []);
      job.deadline = Date.now() + ROOM_COMMAND_TTL * Math.max(1, job.ids.length) + 3000;
      if (!job.ids.length) throw new Error('The desktop command could not be tracked. Check recent activity.');
    } catch (e) {
      sending.current = null;
      if (mounted.current) setSendError(e.message);
    } finally {
      publishPending();
      await refresh();
    }
  }, [publishPending, refresh]);

  const online = !error && roomOnline(data?.controller, now);
  useEffect(() => {
    const job = sending.current;
    if (job?.ids) {
      const receipts = job.ids.map(id => data?.commands?.find(command => command.id === id));
      if (receipts.every(receipt => receipt && !pendingStatus.has(receipt.status))) sending.current = null;
      else if (now >= job.deadline) {
        sending.current = null;
        setSendError('Delivery could not be confirmed. Check recent activity.');
      }
      if (!sending.current) publishPending();
    }
    if (!online && waiting.current.length) {
      waiting.current = [];
      publishPending();
      setSendError('The connection was lost. Unsent changes were cleared.');
    } else if (online) {
      const fresh = waiting.current.filter(change => now - change.createdAt < ROOM_COMMAND_TTL);
      if (fresh.length !== waiting.current.length) {
        waiting.current = fresh;
        publishPending();
        setSendError('A change expired while waiting for the desktop.');
      }
      pump();
    }
  }, [data, now, online, pending, pump, publishPending]);

  const enqueue = useCallback(change => {
    if (!online) return;
    setSendError('');
    waiting.current = appendRoomChange(waiting.current, { ...change, createdAt: Date.now() });
    publishPending();
    pump();
  }, [online, publishPending, pump]);
  const send = useCallback((target, patch) => enqueue({ target, patch }), [enqueue]);
  const applyPreset = useCallback(preset => enqueue({ target: 'all', preset }), [enqueue]);
  const saveSchedule = useCallback(async schedule => {
    const saved = await authApi.post('/room/schedule', schedule);
    if (mounted.current) {
      latest.current = { ...latest.current, schedule: saved };
      setData(latest.current);
    }
    return saved;
  }, []);
  return { ...data, error, sendError, pending, busy: pending.length > 0, now, loading: !data && !error,
    online, refresh, send, applyPreset, saveSchedule };
}
