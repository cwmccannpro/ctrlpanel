import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from './AuthProvider.jsx';
import { initials } from '../lib/helpers.js';

export default function AccountMenu() {
  const { user, displayName, signOut } = useAuth();
  const [open, setOpen] = useState(false);
  const [brokenPhoto, setBrokenPhoto] = useState(null);
  const root = useRef(null);
  const trigger = useRef(null);
  const location = useLocation();
  const photo = user?.user_metadata?.avatar_url || user?.user_metadata?.picture;
  const hasPhoto = typeof photo === 'string' && photo.startsWith('https://') && photo !== brokenPhoto;

  useEffect(() => setOpen(false), [location]);
  useEffect(() => {
    if (!open) return;
    const dismiss = e => { if (!root.current?.contains(e.target)) setOpen(false); };
    const escape = e => {
      if (e.key === 'Escape') { setOpen(false); trigger.current?.focus(); }
    };
    document.addEventListener('pointerdown', dismiss);
    document.addEventListener('focusin', dismiss);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', dismiss);
      document.removeEventListener('focusin', dismiss);
      document.removeEventListener('keydown', escape);
    };
  }, [open]);

  return <div className="account-menu" ref={root}>
    <button className="account-photo" ref={trigger} aria-label="Account menu" title={displayName}
      aria-expanded={open} aria-controls={open ? 'account-options' : undefined}
      onClick={() => setOpen(value => !value)}>
      {hasPhoto ? <img src={photo} referrerPolicy="no-referrer" alt="" onError={() => setBrokenPhoto(photo)} />
        : initials(displayName)}
    </button>
    {open && <div className="account-options" id="account-options">
      <strong>{displayName}</strong>
      <small>{user?.email}</small>
      <Link to="/settings" onClick={() => setOpen(false)}><i className="ti ti-settings" aria-hidden="true" />Account settings</Link>
      <button onClick={() => { setOpen(false); signOut(); }}><i className="ti ti-logout" aria-hidden="true" />Sign out</button>
    </div>}
  </div>;
}
