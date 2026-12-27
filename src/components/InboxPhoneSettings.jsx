import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { inboxApi } from '../lib/inbox.js';
import Card from './shared/Card.jsx';
import InboxPhoneForm from './InboxPhoneForm.jsx';
import '../styles/inbox.css';

export default function InboxPhoneSettings() {
  const { state } = useLocation();
  const navigate = useNavigate();
  const [selected, setSelected] = useState(state?.reconnectPhone || '');
  const [phones, setPhones] = useState(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    setError('');
    inboxApi.status().then(status => {
      if (active) setPhones(status.accounts.filter(account => account.provider === 'twilio'));
    }).catch(() => { if (active) setError('Could not load phone connections.'); });
    return () => { active = false; };
  }, [attempt]);
  const account = phones?.find(phone => phone.id === selected);
  return <Card className="card-section" static>
    <h3 className="card-section-title">Twilio numbers</h3>
    <p className="body-text">Connect an existing number to read its messages in Inbox.</p>
    {error ? <p role="alert">{error} <button className="btn" onClick={() => setAttempt(n => n + 1)}>Retry</button></p>
      : !phones ? <p role="status">Loading numbers…</p>
      : selected === 'new' || account
        ? <InboxPhoneForm account={account} onCancel={() => setSelected('')} onConnected={() => navigate('/inbox', { replace: true })} />
        : <div className="inbox-actions">
          {selected && <span role="alert">That phone connection is no longer available.</span>}
          {phones.map(phone => <button className="btn" key={phone.id} onClick={() => setSelected(phone.id)}>Reconnect {phone.address}</button>)}
          <button className="btn" onClick={() => setSelected('new')}>Connect phone number</button>
        </div>}
  </Card>;
}
