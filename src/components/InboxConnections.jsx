import { useEffect, useRef, useState } from 'react';
import Modal from './shared/Modal.jsx';
import InboxPhoneForm from './InboxPhoneForm.jsx';
import { inboxApi } from '../lib/inbox.js';

export const INBOX_SIGN_INS = [
  { id: 'gmail', name: 'Google', description: 'Gmail and Google Workspace email', icon: 'ti-mail' },
  { id: 'outlook', name: 'Microsoft', description: 'Outlook and Microsoft 365 email', icon: 'ti-mail' },
  { id: 'instagram', name: 'Instagram', description: 'Direct messages for professional accounts', icon: 'ti-brand-instagram' },
  { id: 'facebook', name: 'Facebook', description: 'Messenger conversations for Pages you manage', icon: 'ti-brand-facebook' },
];
export const inboxProviderName = provider => INBOX_SIGN_INS.find(p => p.id === provider)?.name || 'SMS';

export default function InboxConnections({ status, problems, checking, checked, connecting, error, onConnect, onClose, onChanged, phoneAccount, onPhone }) {
  const [busy, setBusy] = useState('');
  const [localError, setLocalError] = useState('');
  const [removing, setRemoving] = useState(null);
  const contentRef = useRef(null);
  useEffect(() => {
    const previous = document.activeElement;
    const modal = contentRef.current?.closest('[role="dialog"]');
    const controls = () => [...modal.querySelectorAll('button:not(:disabled), a[href], input:not(:disabled)')].filter(el => el.getClientRects().length);
    (modal.querySelector('.inbox-phone-form input:not([readonly])') || controls()[0])?.focus();
    const trap = event => {
      if (event.key !== 'Tab') return;
      const elements = controls(), first = elements[0], last = elements.at(-1);
      if (event.shiftKey && (document.activeElement === first || !modal.contains(document.activeElement))) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && (document.activeElement === last || !modal.contains(document.activeElement))) { event.preventDefault(); first?.focus(); }
    };
    document.addEventListener('keydown', trap);
    return () => { document.removeEventListener('keydown', trap); previous?.focus(); };
  }, []);
  const disconnect = async id => {
    setBusy(id); setLocalError('');
    try { await inboxApi.disconnect(id); setRemoving(null); await onChanged(); }
    catch { setLocalError('We could not disconnect this account. Please try again.'); }
    finally { setBusy(''); }
  };
  const disabled = !!busy || !!connecting;
  return <Modal title="Connect your accounts" onClose={onClose} wide className="inbox-connections">
    <p ref={contentRef} className="inbox-muted">Choose a service, sign in, and approve access. You can add more than one account.</p>
    {(error || localError) && <p className="inbox-notice" role="alert">{localError || error}</p>}
    <div className="inbox-sign-ins" aria-label="Add an account">
      {INBOX_SIGN_INS.map(provider => {
        const available = status?.providers?.find(p => p.id === provider.id)?.ready === true;
        return <div className="inbox-provider" key={provider.id}>
          <div className="inbox-connection-row">
            <i className={`ti ${provider.icon} inbox-provider-icon`} aria-hidden="true" />
            <div><strong>{provider.name}</strong><span>{provider.description}</span></div>
            <button className="btn" disabled={disabled || !available} onClick={() => onConnect(provider.id)}>
              {connecting === provider.id ? 'Connecting…' : `Connect ${provider.name}`}
            </button>
          </div>
          {!available && <p className="inbox-availability">{!status && checking ? 'Checking availability…' : 'This connection is not available yet. Please try again later.'}</p>}
        </div>;
      })}
      <div className="inbox-provider">
        <div className="inbox-connection-row">
          <i className="ti ti-message-2 inbox-provider-icon" aria-hidden="true" />
          <div><strong>Text messages</strong><span>Texts on a Twilio phone number</span></div>
          {!phoneAccount && <button className="btn" disabled={disabled || !status} onClick={() => onPhone('new')}>Connect phone number</button>}
        </div>
        {phoneAccount && <InboxPhoneForm key={phoneAccount} account={status?.accounts?.find(a => a.id === phoneAccount)} disabled={disabled}
          onCancel={() => onPhone('')} onConnected={async () => { onPhone(''); await onChanged(); }} />}
      </div>
    </div>
    <p className="inbox-sign-in-note">Connections renew automatically whenever possible. If access expires or is revoked, we’ll ask you to sign in again.</p>
    <h4>Your accounts</h4>
    {!status?.accounts?.length && <p className="inbox-muted">{checking ? 'Loading your accounts…' : status ? 'No accounts connected yet.' : 'Your accounts could not be loaded. Please try again.'}</p>}
    {(status?.accounts || []).map(account => {
      const problem = problems.find(p => p.account === account.id);
      const oauth = INBOX_SIGN_INS.some(p => p.id === account.provider);
      const reconnect = problem?.code === 'reconnect_required';
      const available = !oauth || status.providers?.find(p => p.id === account.provider)?.ready === true;
      return <div className="inbox-saved-account" key={account.id}>
        <div className="inbox-connection-row">
          <div><strong>{account.address}</strong><span>{inboxProviderName(account.provider)} · {problem ? reconnect ? 'Sign-in needed' : 'Needs attention' : checking ? 'Checking connection…' : checked ? 'Connected' : 'Saved account'}</span></div>
          <div className="inbox-actions">
            {reconnect ? <button className="btn btn--primary" disabled={disabled || !available} onClick={() => onConnect(account.provider, account.id)} aria-label={`Reconnect ${account.address}`}>
              {connecting === account.id ? 'Connecting…' : 'Reconnect'}
            </button> : problem && <button className="btn" disabled={disabled || checking} onClick={onChanged}>Retry</button>}
            <button className="btn btn--ghost" disabled={disabled} onClick={() => setRemoving(account.id)} aria-label={`Disconnect ${account.address}`}>Disconnect</button>
          </div>
        </div>
        {problem && <p className="inbox-availability">{reconnect ? 'Sign in again to resume receiving messages.' : 'Messages could not refresh. Previously loaded messages may be out of date.'}{reconnect && !available ? ' Reconnection is temporarily unavailable. Please try again later.' : ''}</p>}
        {removing === account.id && <div className="inbox-disconnect-confirm">
          <p>Disconnect {account.address}? Your messages stay in the original app.</p>
          <div className="inbox-actions"><button className="btn" disabled={disabled} onClick={() => setRemoving(null)}>Keep account</button>
            <button className="btn" disabled={disabled} onClick={() => disconnect(account.id)}>{busy === account.id ? 'Disconnecting…' : 'Confirm disconnect'}</button></div>
        </div>}
      </div>;
    })}
    <p className="inbox-sign-in-note">Texts on your personal phone and personal Facebook chats can’t be shown here.</p>
  </Modal>;
}
