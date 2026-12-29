import { useEffect, useState } from 'react';
import { googleAccountAvailable, signInWithGoogle } from '../lib/supabase.js';

export default function GoogleAccountButton({ destination }) {
  const [available, setAvailable] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    googleAccountAvailable(controller.signal).then(setAvailable).catch(() => {});
    return () => controller.abort();
  }, []);
  if (!available) return null;
  async function connect() {
    setBusy(true);
    setError('');
    try { await signInWithGoogle(destination); }
    catch { setError('Google sign-in could not start. Try again.'); setBusy(false); }
  }
  return <><button type="button" className="btn" disabled={busy} onClick={connect}>
    <i className="ti ti-brand-google" />{busy ? 'Opening Google…' : 'Continue with Google'}
  </button>{error && <p role="alert">{error}</p>}</>;
}
