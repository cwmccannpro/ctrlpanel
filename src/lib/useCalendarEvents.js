import { useEffect, useMemo, useState } from 'react';
import { useRows } from './useData.js';
import { gcal, ical, icloud } from './api.js';
import { mergeCalendarSources, writableCalendarProviders } from './calendarEdit.js';
import { useIcalFeeds } from './useIcalFeeds.js';

const DAY = 86400000;
const CHANGED = 'ctrlpanel:calendar-changed';

/** Refresh mounted calendar views after a write or connection change. */
export function refreshCalendarEvents() {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(CHANGED));
}

export function useCalendarRevision() {
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const bump = () => setRevision((r) => r + 1);
    window.addEventListener(CHANGED, bump);
    window.addEventListener('focus', bump);
    return () => {
      window.removeEventListener(CHANGED, bump);
      window.removeEventListener('focus', bump);
    };
  }, []);
  return revision;
}

/**
 * Calendar events from the same sources the Calendar page uses: Google when connected,
 * else the local Supabase table, plus iCloud (read + write) and the user's read-only
 * .ics feeds. The same event from a feed and from iCloud appears once.
 * Shared by the dashboard and projects.
 */
export function useCalendarSources() {
  const { rows: localRows } = useRows('calendar_events', []);
  const [gEvents, setGEvents] = useState(null);
  const [google, setGoogle] = useState(null);
  const [appleEvents, setAppleEvents] = useState([]);
  const [apple, setApple] = useState(null);
  const [feedEvents, setFeedEvents] = useState([]);
  const revision = useCalendarRevision();
  const feeds = useIcalFeeds();
  const feedKey = JSON.stringify(feeds);

  useEffect(() => {
    let on = true;
    const now = Date.now();
    gcal.status()
      .then(async (s) => {
        if (!on) return;
        setGoogle(s);
        const result = s.connected ? await gcal.list({ timeMin: new Date(now - 14 * DAY).toISOString(), timeMax: new Date(now + 90 * DAY).toISOString() }) : null;
        if (on) setGEvents(result?.events?.map((e) => s.writable === false ? { ...e, editable: false } : e) ?? null);
      })
      .catch(() => {});
    return () => { on = false; };
  }, [revision]);

  useEffect(() => {
    let on = true;
    const now = Date.now();
    icloud.status()
      .then((s) => {
        if (!on) return null;
        setApple(s);
        return s.connected ? icloud.list({ timeMin: new Date(now - 14 * DAY).toISOString(), timeMax: new Date(now + 90 * DAY).toISOString() }) : null;
      })
      .then((r) => { if (on) setAppleEvents(r?.events || []); })
      .catch(() => {});
    return () => { on = false; };
  }, [revision]);

  useEffect(() => {
    let on = true;
    if (!feeds.length) {
      setFeedEvents([]);
      return undefined;
    }
    const now = Date.now();
    ical.events(feeds, { timeMin: new Date(now - 14 * DAY).toISOString(), timeMax: new Date(now + 90 * DAY).toISOString() })
      .then((r) => { if (on) setFeedEvents(r.events || []); })
      .catch(() => { if (on) setFeedEvents([]); });
    return () => { on = false; };
    // feedKey captures the feed list's content; `feeds` itself is derived from it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [feedKey, revision]);

  const base = gEvents ?? localRows;
  const events = useMemo(
    () => mergeCalendarSources({ base, icloud: appleEvents, feeds: feedEvents }),
    [base, appleEvents, feedEvents]
  );
  return { events, providers: writableCalendarProviders(google, apple) };
}

export function useCalendarEvents() {
  return useCalendarSources().events;
}
