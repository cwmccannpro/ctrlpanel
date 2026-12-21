import { useState } from 'react';
import { useToast } from '../Toaster.jsx';
import { businessApi } from '../../lib/businessStore.js';
import { renderTemplate } from '../../lib/business.js';

/** Writes one email or text to a contact. Merge fields like {{contact.first_name}} are filled in. */
export default function BusinessComposer({ business, contact, channel, onSent }) {
  const toast = useToast();
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState(channel === 'sms' ? 'Hi {{contact.first_name}}, ' : 'Hi {{contact.first_name}},\n\n\n\n{{business.name}}');
  const [busy, setBusy] = useState(false);
  const preview = renderTemplate(body, { contact, business });

  async function send(event) {
    event.preventDefault();
    setBusy(true);
    try {
      const result = await businessApi.send(business.id, { contactId: contact.id, channel, subject: renderTemplate(subject, { contact, business }), body: preview });
      if (result.status === 'sent') toast('Sent');
      else if (result.status === 'queued') toast('Queued: it goes out after quiet hours');
      else toast({ tone: 'error', message: result.error || 'Not sent' });
      onSent?.();
    } catch (error) {
      toast({ tone: 'error', message: error.message });
    }
    setBusy(false);
  }

  return (
    <form className="biz-composer" onSubmit={send}>
      {channel === 'email' && <input className="input" placeholder="Subject" value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={200} required />}
      <textarea className="input" rows={channel === 'sms' ? 3 : 6} value={body} onChange={(e) => setBody(e.target.value)} maxLength={channel === 'sms' ? 1200 : 20000} autoFocus />
      <div className="biz-composer-foot">
        <span className="biz-muted">To {channel === 'sms' ? contact.phone : contact.email}{channel === 'sms' ? ` · ${preview.length} chars` : ''}</span>
        <button className="btn btn--sm btn--accent" type="submit" disabled={busy || !preview.trim()}>{busy ? 'Sending…' : 'Send'}</button>
      </div>
    </form>
  );
}
