import { useEffect, useRef, useState } from 'react';
import { inboxApi } from '../lib/inbox.js';
import { normalizePhone } from '../lib/business.js';

// Texting has no provider sign-in page, so its key is entered here once and saved only on the server.
export default function InboxPhoneForm({ account, disabled, onCancel, onConnected }) {
  const [draft, setDraft] = useState({ phone: account?.address || '', accountSid: '', apiKeySid: '', apiKeySecret: '' });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const form = useRef(null);
  useEffect(() => { form.current?.querySelector('input:not([readonly])')?.focus(); }, []);
  const set = key => event => setDraft(current => ({ ...current, [key]: event.target.value }));
  const submit = async event => {
    event.preventDefault();
    if (saving) return;
    const phone = normalizePhone(draft.phone), accountSid = draft.accountSid.trim(), apiKeySid = draft.apiKeySid.trim(), apiKeySecret = draft.apiKeySecret.trim();
    if (!phone) { setError('Enter the full phone number, with its country code if it is outside the US.'); return; }
    if (!/^AC[\da-f]{32}$/i.test(accountSid)) { setError('The Account SID starts with AC and has 34 characters.'); return; }
    if (!/^SK[\da-f]{32}$/i.test(apiKeySid)) { setError('The API key SID starts with SK and has 34 characters.'); return; }
    if (!apiKeySecret) { setError('Enter the API key secret.'); return; }
    setSaving(true); setError('');
    try {
      await inboxApi.connectPhone({ phone, accountSid, apiKeySid, apiKeySecret, ...(account ? { account: account.id } : {}) });
      await onConnected();
    } catch (e) { setError(e.message || 'We could not connect this number. Please try again.'); setSaving(false); }
  };
  const field = (key, label, props) => <label className="field"><span className="field-label">{label}</span>
    <input className="input" value={draft[key]} onChange={set(key)} autoComplete="off" spellCheck={false} {...props} /></label>;
  return <form ref={form} className="inbox-phone-form" onSubmit={submit} aria-label="Connect a phone number">
    <p>In the <a href="https://console.twilio.com/" target="_blank" rel="noreferrer">Twilio Console</a>, copy your Account SID, then create an API key just for this Inbox. Twilio shows the secret once.</p>
    <div className="inbox-phone-fields">
      {field('phone', 'Phone number', { type: 'tel', placeholder: '+1 415 555 0123', readOnly: !!account })}
      {field('accountSid', 'Account SID', { placeholder: 'AC…' })}
      {field('apiKeySid', 'API key SID', { placeholder: 'SK…' })}
      {field('apiKeySecret', 'API key secret', { type: 'password', autoComplete: 'new-password' })}
    </div>
    {error && <p className="inbox-notice" role="alert">{error}</p>}
    <p className="inbox-availability">This only reads texts, so it works without A2P registration. Sending texts from a US number needs it.</p>
    <div className="inbox-actions"><button className="btn btn--primary" type="submit" disabled={disabled || saving}>{saving ? 'Checking…' : account ? 'Reconnect number' : 'Connect number'}</button>
      <button className="btn btn--ghost" type="button" disabled={saving} onClick={onCancel}>Cancel</button></div>
  </form>;
}
