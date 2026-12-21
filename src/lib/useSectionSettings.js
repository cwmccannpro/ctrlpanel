import { useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

// Consume a menu request once so reopening the same section works without a remount.
export default function useSectionSettings(section, setOpen, value = true) {
  const { pathname, search, hash } = useLocation();
  const navigate = useNavigate();
  useEffect(() => {
    const params = new URLSearchParams(search);
    if (params.get('settings') !== section) return;
    setOpen(value);
    params.delete('settings');
    navigate({ pathname, search: params.toString(), hash }, { replace: true });
  }, [pathname, search, hash, navigate, section, setOpen, value]);
}
