import { useState } from 'react';
import Modal from './shared/Modal.jsx';
import { gcal } from '../lib/api.js';
import '../styles/calendar-edit.css';

export default function CalendarGoogle({ status, message, onDisconnected, onClose }) {
  const [busy, setBusy] = useState('');
  const [error, setError] = useState(message || '');

  const connect = async () => {
    setBusy('connect');
    setError('');
    try {
      await gcal.connect();
    } catch (e) {
      setError(e.message);
      setBusy('');
    }
  };

  const disconnect = async () => {
    setBusy('disconnect');
    setError('');
    try {
      await gcal.disconnect();
      onDisconnected();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy('');
    }
  };

  return (
    <Modal title="Google Calendar" onClose={busy ? undefined : onClose}>
      <div className="cal-icloud">
        {status.connected && (
          <div className="cal-icloud-account">
            <i className="ti ti-brand-google" />
            <div>
              <strong>{status.email || 'Google account'}</strong>
              <small>{status.writable === false ? 'Reconnect to grant read and write access.' : 'Read and write access'}</small>
            </div>
            <button className="btn btn--sm btn--ghost" disabled={Boolean(busy)} onClick={disconnect}>
              {busy === 'disconnect' ? 'Disconnecting…' : 'Disconnect'}
            </button>
          </div>
        )}
        {!status.ready ? (
          <p className="cal-icloud-bad" role="alert">{status.error || 'Google Calendar setup is required on the CTRLpanel server.'}</p>
        ) : (
          <>
            {!status.connected && <p className="cal-icloud-help">Sign in with Google to view your calendars and create, edit, or delete events on calendars you can manage.</p>}
            <div className="row">
              <button className="btn btn--accent" disabled={Boolean(busy)} onClick={connect}>
                {busy === 'connect' ? 'Opening Google…' : status.connected ? 'Reconnect' : 'Connect Google Calendar'}
              </button>
              {status.connected && <a className="btn btn--ghost" href="https://calendar.google.com" target="_blank" rel="noopener noreferrer">Open Google Calendar ↗</a>}
            </div>
          </>
        )}
        {error && <p className="cal-icloud-bad" role="alert">{error}</p>}
      </div>
    </Modal>
  );
}
