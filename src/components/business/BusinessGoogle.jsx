import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useToast } from '../Toaster.jsx';
import { businessApi } from '../../lib/businessStore.js';

/** Connects one Google Business Profile location to this business and syncs its reviews. */
export default function BusinessGoogle({ business, onSynced }) {
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const [status, setStatus] = useState(null);
  const [locations, setLocations] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    businessApi.google.status(business.id).then((s) => live && setStatus(s)).catch((e) => live && setStatus({ error: e.message }));
    return () => { live = false; };
  }, [business.id]);
  useEffect(() => {
    const result = params.get('google');
    if (!result) return;
    toast(result === 'connected' ? { message: 'Google connected. Pick the location.' } : { tone: 'error', message: 'Google sign-in did not finish. Try again.' });
    setParams((p) => { const next = new URLSearchParams(p); next.delete('google'); next.set('view', 'reviews'); return next; }, { replace: true });
  }, [params, setParams, toast]);

  async function act(fn) {
    setBusy(true);
    try { await fn(); } catch (error) { toast({ tone: 'error', message: error.message }); }
    setBusy(false);
  }
  const connect = () => act(async () => { window.location.assign((await businessApi.google.connect(business.id)).url); });
  const list = () => act(async () => setLocations((await businessApi.google.locations(business.id)).locations));
  const choose = (location) => act(async () => {
    const result = await businessApi.google.choose(business.id, location);
    setStatus((s) => ({ ...s, location: location.title }));
    setLocations(null);
    toast(`${result.synced} reviews imported`);
    onSynced?.();
  });
  const sync = () => act(async () => { const r = await businessApi.google.sync(business.id); toast(r.synced ? `${r.synced} new reviews` : 'Up to date'); onSynced?.(); });
  const disconnect = () => act(async () => { await businessApi.google.disconnect(business.id); setStatus((s) => ({ ...s, connected: false, location: null })); });

  if (!status) return null;
  if (status.error) return <p className="biz-muted">{status.error}</p>;
  if (!status.configured) return <p className="biz-note"><i className="ti ti-brand-google" aria-hidden="true" /> Google Business Profile sign-in is not set up on the server yet (see docs/business-workspaces.md).</p>;
  return (
    <div className="biz-google">
      <i className="ti ti-brand-google" aria-hidden="true" />
      {!status.connected && <button className="btn btn--sm" type="button" onClick={connect} disabled={busy}>Connect Google profile</button>}
      {status.connected && !status.location && !locations && <button className="btn btn--sm btn--accent" type="button" onClick={list} disabled={busy}>Pick location</button>}
      {status.connected && status.location && (
        <>
          <span>{status.location}</span>
          {status.synced_at && <span className="biz-muted">synced {new Date(status.synced_at).toLocaleString()}</span>}
          <button className="btn btn--sm btn--ghost" type="button" onClick={sync} disabled={busy}><i className="ti ti-refresh" /> Sync</button>
        </>
      )}
      {status.connected && <button className="btn btn--sm btn--ghost" type="button" onClick={disconnect} disabled={busy}>Disconnect</button>}
      {locations && (
        <ul className="biz-locations">
          {locations.length === 0 && <li className="biz-muted">No locations on this Google account.</li>}
          {locations.map((l) => <li key={l.location}><button type="button" className="btn btn--sm" onClick={() => choose(l)} disabled={busy}>{l.title}</button> <span className="biz-muted">{l.address}</span></li>)}
        </ul>
      )}
    </div>
  );
}
