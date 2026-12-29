import { Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import Sidebar from './components/Sidebar.jsx';
import BubbleNavigation from './components/BubbleNavigation.jsx';
import './styles/navigationGlass.css';
import './styles/workspace.css';
import './styles/glass.css';
import './styles/velvet.css';
import './styles/pageRhythm.css';
import { applyClarity, glassBackground, glassClarity } from './lib/glass.js';
import NativeDragPreview from './components/NativeDragPreview.jsx';
import GlassLens from './components/GlassLens.jsx';
import { acknowledgeAction, trackGlassLight } from './lib/interaction.js';
import { MasterControllerProvider, MasterControllerDock } from './components/MasterController.jsx';
import { WorkspaceProvider } from './components/WorkspaceProvider.jsx';
import { ToastProvider } from './components/Toaster.jsx';
import { CommandPaletteProvider, useCommandPalette } from './components/CommandPalette.jsx';
import { useAuth } from './components/AuthProvider.jsx';
import { formatLongDate, profileHeading } from './lib/helpers.js';
import { useMediaQuery, MOBILE_QUERY } from './lib/useMediaQuery.js';
import OfflineBanner from './components/OfflineBanner.jsx';
import ErrorBoundary from './components/ErrorBoundary.jsx';
import PageLoading from './components/PageLoading.jsx';
import PinnedLinks from './components/PinnedLinks.jsx';
import AccountMenu from './components/AccountMenu.jsx';
import BarTools from './components/BarTools.jsx';
import CaptureMenu from './components/CaptureMenu.jsx';
import { pageLoaders } from './routes.jsx';
import { prefetchPages } from './lib/prefetch.js';

function DateClock() {
  const { displayName } = useAuth();
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    let timer;
    function tick() {
      clearTimeout(timer);
      setNow(new Date());
      timer = setTimeout(tick, 1000 - Date.now() % 1000);
    }
    tick();
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', tick);
    };
  }, []);
  const time = now.toTimeString().slice(0, 8);
  const fullDate = formatLongDate(now);
  const name = profileHeading(displayName === 'there' ? '' : displayName);
  return <div className="topbar-identity">
    {name && <div className="topbar-name" title={name}>{name}</div>}
    <div className="topbar-date" title={fullDate}>
      <span className="date-full">{fullDate}</span>
      <span className="date-short">{now.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</span>
      <time dateTime={time}>{time}</time>
    </div>
  </div>;
}

function Topbar({ tools, showMenu, navOpen, onMenu, showIdentity }) {

  const palette = useCommandPalette();
  const navigate = useNavigate();
  const location = useLocation();
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (params.get('capture') !== '1') return;
    params.delete('capture');palette.open();
    navigate({pathname:location.pathname,search:params.toString(),hash:location.hash},{replace:true});
  }, [location,navigate,palette]);
  useEffect(() => {
    function shortcut(e) {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.repeat ||
          e.target.closest?.('input,textarea,select,[contenteditable="true"],[role="dialog"]') || document.querySelector('[aria-modal="true"]')) return;
      const path = ['/dashboard', '/today', '/ventures', '/studio', '/life'][Number(e.key) - 1];
      if (path) { e.preventDefault(); navigate(path); }
      if (e.key.toLowerCase() === 'c') { e.preventDefault(); palette.open(); }
    }
    window.addEventListener('keydown', shortcut);
    return () => window.removeEventListener('keydown', shortcut);
  }, [navigate, palette]);
  return (
    <header className="app-topbar">

      {showMenu && (
        <button className="topbar-menu" onClick={onMenu} aria-label={navOpen ? 'Close menu' : 'Open menu'} aria-expanded={navOpen} aria-controls="app-sidebar">
          <i className={`ti ${navOpen ? 'ti-x' : 'ti-menu-2'}`} />
        </button>
      )}
      {showIdentity && <DateClock />}
      <PinnedLinks />
      <button className="topbar-search" onClick={palette.open} aria-label="Search or jump to anything" title={`Search & quick add (${palette.modKey}+K)`}>
        <i className="ti ti-search" />
        <span className="topbar-search-label">Search</span>
        <kbd className="cmdk-kbd">{palette.modKey}+K</kbd>
      </button>
      <CaptureMenu />
      {tools && <BarTools />}
      <AccountMenu />
    </header>
  );
}

export default function App() {
  const { settings } = useAuth();
  const navigation = settings?.ui_preferences?.navigation;
  const bubbles = navigation?.layout === 'bubbles';
  const collapsed = typeof settings?.sidebar_collapsed === 'boolean'
    ? settings.sidebar_collapsed
    : localStorage.getItem('ctrlpanel-sidebar') === 'collapsed';
  // Phones: the sidebar is an off-canvas drawer opened from the topbar.
  const isMobile = useMediaQuery(MOBILE_QUERY);
  const [navOpen, setNavOpen] = useState(false);
  const identityInSidebar = !bubbles && (isMobile ? navOpen : !collapsed);
  const { pathname, search, hash } = useLocation();
  const content = useRef(null);
  const taskView = pathname === '/calendar' && new URLSearchParams(search).get('view') === 'tasks';
  useLayoutEffect(() => {
    content.current?.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }, [pathname, taskView]);
  const tab = pathname.split('/')[1] || 'dashboard';
  const finish = navigation?.['finish-' + tab];
  const glass = finish === 'glass' || (finish !== 'solid' && navigation?.glass !== false);
  const clarity = glassClarity(settings?.ui_preferences?.appearance);
  useLayoutEffect(() => applyClarity(clarity), [clarity]);
  const standalone = pathname === '/drive' || /^\/read\/[^/]+\/?$/i.test(pathname);
  useEffect(() => { setNavOpen(false); }, [pathname, search, hash, isMobile]);
  useEffect(() => standalone || window.CTRLDrive ? undefined : prefetchPages(pageLoaders), [standalone, pathname]);
  useEffect(() => {
    if (!navOpen) return undefined;
    const onKey = (e) => e.key === 'Escape' && setNavOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [navOpen]);
  if (standalone) return <ToastProvider><ErrorBoundary resetKey={pathname}><Suspense fallback={<PageLoading />}><Outlet /></Suspense></ErrorBoundary></ToastProvider>;
  return (
    <WorkspaceProvider>
      <ToastProvider>
        <MasterControllerProvider>
          <CommandPaletteProvider>
            <div onClickCapture={acknowledgeAction} onPointerMove={glass ? trackGlassLight : undefined}
              className={`app-shell${glass ? ' has-glass' : ''}`}
              data-wallpaper={glass ? glassBackground(settings?.ui_preferences?.appearance) : undefined}>
              {!bubbles && <Sidebar collapsed={collapsed && !isMobile} drawer={isMobile} open={navOpen}
                identity={identityInSidebar && <DateClock />} onClose={() => setNavOpen(false)} />}
              {!bubbles && isMobile && navOpen && <div className="nav-backdrop" onClick={() => setNavOpen(false)} aria-hidden="true" />}
              <main className="app-main">
                <OfflineBanner />
                <Topbar tools={!isMobile} showIdentity={!identityInSidebar} showMenu={isMobile && !bubbles} navOpen={navOpen} onMenu={() => setNavOpen((v) => !v)} />
                {bubbles && <BubbleNavigation />}
                <div className="app-content" ref={content}>
                  {/* A page that crashes or is still loading never takes the sidebar/topbar down. */}
                  <ErrorBoundary resetKey={pathname}>
                    <Suspense fallback={<PageLoading />}>
                      <Outlet />
                    </Suspense>
                  </ErrorBoundary>
                </div>
              </main>
              <MasterControllerDock />
              {glass && <GlassLens controls />}
              {glass && <NativeDragPreview key={pathname} />}
            </div>
          </CommandPaletteProvider>
        </MasterControllerProvider>
      </ToastProvider>
    </WorkspaceProvider>
  );
}
