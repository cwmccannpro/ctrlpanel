import { employeeProfiles } from '../lib/employees.js';
import { useWorkspace } from '../components/WorkspaceProvider.jsx';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { sections, settingsPath, editors } from '../lib/sectionSettings.js';
import { sidebarItemVisible } from '../lib/sidebarNavigation.js';
import '../styles/settings.css';
import { lazy, Suspense, useState, useEffect, useRef } from 'react';
import Card from '../components/shared/Card.jsx';
import Modal from '../components/shared/Modal.jsx';
import { useAuth } from '../components/AuthProvider.jsx';
import { saveUserSettings, saveProfile } from '../lib/supabase.js';
import NutritionSettings from '../components/NutritionSettings.jsx';
import AiUsage from '../components/AiUsage.jsx';
import SidebarVisibility from '../components/SidebarVisibility.jsx';
import { ACCENT_OPTIONS, getSavedAccent, resolveAccent, saveAccent, FONT_SIZES } from '../lib/helpers.js';
import { THEMES, getSavedTheme, saveTheme } from '../lib/themes.js';
import GlassClarity from '../components/GlassClarity.jsx';
import { GLASS_BACKGROUNDS, glassBackground } from '../lib/glass.js';
import { LOOKS, currentLook } from '../lib/looks.js';

const InboxPhoneSettings = lazy(() => import('../components/InboxPhoneSettings.jsx'));
const WidgetSettings = lazy(() => import('../components/WidgetSettings.jsx'));

function applyFontSize(size) {
  document.documentElement.style.setProperty('--font-scale', FONT_SIZES[size] || '16px');
}

// Built-in connectors the user can enable + configure.
const KNOWN_CONNECTORS = [
  { type: 'anthropic', name: 'Anthropic (Claude AI)', icon: 'ti-sparkles', fields: [{ key: 'key', label: 'API Key', type: 'password', placeholder: 'sk-ant-…' }] },
  { type: 'alpha_vantage', name: 'Stock Prices (Alpha Vantage)', icon: 'ti-chart-line', fields: [{ key: 'key', label: 'API Key', type: 'password' }] },
  { type: 'google_calendar', name: 'Google Calendar', icon: 'ti-calendar', fields: [{ key: 'url', label: 'Webhook / OAuth URL', type: 'text', placeholder: 'configured on backend' }] },
];

const Socials = lazy(() => import('./socials/Socials.jsx'));

const categories = [
  ['profile', 'Profile', 'user', 'Manage your name and account details.'],
  ['appearance', 'Appearance', 'palette', 'Choose your finish, background, theme and accent.'],
  ['navigation', 'Navigation', 'layout-sidebar', 'Choose a layout and arrange your tabs.'],
  ['connectors', 'Connectors', 'plug', 'Manage integrations and personal API keys.'],
  ['widgets', 'Widgets', 'app-window', 'Capture ideas from your desktop and phone.'],
  ['usage', 'AI usage', 'sparkles', 'Review your daily usage and limits.'],
  ['data', 'Local data', 'database', 'Transfer or reset preferences stored in this browser.'],
];

let tmpId = 0;

export default function Settings() {
  const { user, profile, setProfile, displayName, settings, connectors, refreshSettings, updateUiPreferences } = useAuth();

  const [name, setName] = useState('');
  const [accent, setAccent] = useState(getSavedAccent());
  const [theme, setTheme] = useState(getSavedTheme());
  const [font, setFont] = useState('Medium');
  const [sidebar, setSidebar] = useState(localStorage.getItem('ctrlpanel-sidebar') || 'full');
  const navigation = settings?.ui_preferences?.navigation;
  const background = glassBackground(settings?.ui_preferences?.appearance);
  const activeLook = currentLook({ theme, background, accent, glass: navigation?.glass !== false });
  const bubbles = navigation?.layout === 'bubbles';
  const [savingNav, setSavingNav] = useState(false);
  const changeNavigation = patch => saveTab('navigation', patch);
  const [conns, setConns] = useState([]);
  const [addCustom, setAddCustom] = useState(null);
  const [resetOpen, setResetOpen] = useState(false);
  const [saved, setSaved] = useState('');
  const fileRef = useRef(null);

  // Sync local state from the loaded profile/settings
  useEffect(() => {
    setName(profile?.full_name || displayName || '');
  }, [profile, displayName]);

  useEffect(() => {
    if (settings) setAccent(resolveAccent(settings.accent_color));
    if (settings?.font_size) setFont(settings.font_size);
    if (typeof settings?.sidebar_collapsed === 'boolean') {
      setSidebar(settings.sidebar_collapsed ? 'collapsed' : 'full');
    }
    // Merge saved connectors with the known built-ins for display
    const list = [...(connectors || [])];
    KNOWN_CONNECTORS.forEach((k) => {
      if (!list.find((c) => c.type === k.type)) list.push({ id: k.type, type: k.type, name: k.name, enabled: false, config: {} });
    });
    setConns(list);
  }, [settings, connectors]);

  const flash = (msg) => {
    setSaved(msg);
    setTimeout(() => setSaved(''), 3000);
  };

  const persistSettings = async (patch) => {
    if (!user?.id) return false;
    try {
      await saveUserSettings(user.id, patch);
      await refreshSettings();
      return true;
    } catch (error) {
      flash(`Couldn’t save settings: ${error.message}`);
      return false;
    }
  };

  const persistConnectors = async (next) => {
    setConns(next);
    await persistSettings({ connectors: next });
  };

  const saveName = async () => {
    if (!user?.id || name === (profile?.full_name || displayName)) return;
    try {
      const { data, error } = await saveProfile(user.id, { full_name: name });
      if (error || !data?.length) throw error || new Error('Profile unavailable.');
      setProfile(data[0]);
      flash('Profile saved.');
    } catch (error) { flash('Could not save profile. ' + error.message); }
  };

  const pickTheme = (id) => {
    setTheme(id);
    saveTheme(id);
    updateUiPreferences('appearance', { theme: id }).catch(() => {});
  };

  const pickAccent = (hex) => {
    setAccent(hex);
    saveAccent(hex);
    persistSettings({ accent_color: hex });
  };

  // Settings reload from the server after the accent saves, so the theme has to be stored first.
  const pickLook = async (look) => {
    const previous = theme;
    setSavingNav(true);
    setTheme(look.theme);
    saveTheme(look.theme);
    try {
      await updateUiPreferences('appearance', { theme: look.theme, background: look.background });
      if (navigation?.glass === false) await updateUiPreferences('navigation', { glass: true });
      setAccent(look.accent);
      saveAccent(look.accent);
      await persistSettings({ accent_color: look.accent });
    } catch (error) {
      setTheme(previous);
      saveTheme(previous);
      flash('Could not save changes. ' + error.message);
    } finally { setSavingNav(false); }
  };

  const pickFont = (size) => {
    setFont(size);
    localStorage.setItem('ctrlpanel-font', size);
    applyFontSize(size);
    persistSettings({ font_size: size });
  };

  const setSidebarMode = async (mode) => {
    setSidebar(mode);
    localStorage.setItem('ctrlpanel-sidebar', mode);
    const savedToSupabase = await persistSettings({ sidebar_collapsed: mode === 'collapsed' });
    if (savedToSupabase) window.location.reload();
  };


  const toggleConnector = (id) =>
    persistConnectors(conns.map((c) => (c.id === id ? { ...c, enabled: !c.enabled } : c)));

  const setConnectorField = (id, key, value) =>
    setConns((prev) => prev.map((c) => (c.id === id ? { ...c, config: { ...c.config, [key]: value } } : c)));

  const removeConnector = (id) => persistConnectors(conns.filter((c) => c.id !== id));

  const saveCustom = () => {
    if (!addCustom.name?.trim()) return;
    const c = { id: `c-${Date.now()}-${tmpId++}`, type: 'custom', name: addCustom.name, enabled: true, config: { key: addCustom.key || '', url: addCustom.url || '' } };
    persistConnectors([...conns, c]);
    setAddCustom(null);
  };

  const exportData = () => {
    const data = {};
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k?.startsWith('ctrlpanel-')) data[k] = localStorage.getItem(k);
    }
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'ctrlpanel-data.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const importData = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(String(reader.result));
        Object.entries(data).forEach(([k, v]) => localStorage.setItem(k, v));
        window.location.reload();
      } catch {
        alert('Invalid data file.');
      }
    };
    reader.readAsText(file);
  };

  const resetLocal = () => {
    Object.keys(localStorage)
      .filter((k) => k.startsWith('ctrlpanel-'))
      .forEach((k) => localStorage.removeItem(k));
    window.location.reload();
  };

  const knownMeta = (type) => KNOWN_CONNECTORS.find((k) => k.type === type);

  const { projects, crmBoards } = useWorkspace();
  const { hash } = useLocation();
  const navigate = useNavigate();
  const requested = hash === '#nutrition' ? 'health' : hash.slice(1);
  const section = sections.find(item => item.key === requested);
  const [key, title, icon, description] = section
    ? [section.key, section.label, null, 'Manage this tab and its workspace preferences.']
    : categories.find(([id]) => id === requested) || categories[0];
  const sectionId = section?.id || section?.to;
  const shown = sidebarItemVisible(settings?.ui_preferences?.velvetMenuVisibility, sectionId);
  const saveTab = async (group, patch) => {
    setSavingNav(true);
    try { await updateUiPreferences(group, patch); }
    catch (error) { flash('Could not save changes. ' + error.message); }
    finally { setSavingNav(false); }
  };

  return (
    <div className="settings-page fade-in">
      <h1 className="page-title">Settings</h1>
      <a className="btn" href="/welcome">Account setup</a>
      <div className="settings-layout">
        <nav className="settings-rail" aria-label="Settings categories">
          {categories.map(([id, label, glyph]) => <Link key={id} to={'/settings#' + id} aria-current={id === key ? 'page' : undefined}>
            <i className={'ti ti-' + glyph} />{label}
          </Link>)}
          <label htmlFor="settings-tab">Tab settings</label>
          <select id="settings-tab" className="select" value={section?.key || ''} onChange={e => navigate('/settings#' + e.target.value)}>
            <option value="" disabled>Choose a tab</option>
            {sections.map(item => <option key={item.key} value={item.key}>{item.label}</option>)}
          </select>
        </nav>
        <section className="settings-content" aria-labelledby="settings-title">
          <header><i className={'ti ' + (section?.icon || 'ti-' + icon)} />
            <div><h2 id="settings-title">{title}</h2><p>{description}</p></div>
          </header>
          {saved && <p role="status" className="body-text">{saved}</p>}
          {key === 'profile' && <>
            <Card className="card-section" static>
              <div className="field">
                <label className="field-label" htmlFor="settings-name">Display name</label>
                <input id="settings-name" className="input" value={name} onChange={(e) => setName(e.target.value)} onBlur={saveName} />
              </div>
              <div className="field">
                <label className="field-label" htmlFor="settings-email">Email</label>
                <input id="settings-email" className="input" value={user?.email || ''} disabled />
              </div>
            </Card>
          </>}
          {key === 'appearance' && <>
            <Card className="card-section" static>
              <h3 className="card-section-title" id="looks">Looks</h3>
              <p className="body-text">Each look sets the theme, glass background and accent together.</p>
              <div className="background-grid" role="group" aria-labelledby="looks">
                {LOOKS.map((look) => {
                  const active = look.id === activeLook;
                  const { base, surface, text, muted } = THEMES.find((t) => t.id === look.theme).preview;
                  return (
                    <button type="button" key={look.id} aria-pressed={active} disabled={savingNav} onClick={() => !active && pickLook(look)}>
                      <span className="background-preview look-preview" data-wallpaper={look.background} aria-hidden="true"
                        style={{ '--p-base': base, '--p-surface': surface, '--p-text': text, '--p-muted': muted, '--p-accent': look.accent }}>
                        <span className="tp-main"><span className="tp-line" /><span className="tp-line short" /><span className="tp-dot" /></span>
                      </span>
                      {look.name}
                      {active && <i className="ti ti-check" aria-hidden="true" />}
                    </button>
                  );
                })}
              </div>
            </Card>
            <Card className="card-section" static>
              <div className="spread" style={{ marginBottom: 12 }}>
                <span className="body-text">Surface finish</span>
                <div className="segmented">
                  {['Glass', 'Solid'].map(label => {
                    const glass = label === 'Glass';
                    const active = glass === (navigation?.glass !== false);
                    return <button key={label} disabled={savingNav} className={active ? 'active' : ''} aria-pressed={active} onClick={() => changeNavigation({ glass })}>{label}</button>;
                  })}
                </div>
              </div>
              <GlassClarity appearance={settings?.ui_preferences?.appearance} solid={navigation?.glass === false}
                onSave={translucency => updateUiPreferences('appearance', { translucency })}
                onError={error => flash('Could not save changes. ' + error.message)} />
              <div className="background-picker" role="group" aria-labelledby="glass-background">
                <h3 className="card-section-title" id="glass-background">Glass background</h3>
                {navigation?.glass === false && <p className="body-text">This background appears on pages that use Glass.</p>}
                <div className="background-grid">
                  {GLASS_BACKGROUNDS.map(({ id, name }) => (
                    <button type="button" key={id} aria-pressed={id === background} disabled={savingNav}
                      onClick={() => id !== background && saveTab('appearance', { background: id })}>
                      <span className="background-preview" data-wallpaper={id} aria-hidden="true" />
                      {name}
                      {id === background && <i className="ti ti-check" aria-hidden="true" />}
                    </button>
                  ))}
                </div>
              </div>
              <div className="spread">
                <span className="body-text">Font size</span>
                <div className="segmented">
                  {Object.keys(FONT_SIZES).map((s) => (
                    <button key={s} className={font === s ? 'active' : ''} onClick={() => pickFont(s)}>{s}</button>
                  ))}
                </div>
              </div>
            </Card>
            <Card className="card-section" static>
              <div className="card-section-title">Theme</div>
              <div className="theme-grid" role="radiogroup" aria-label="Theme">
                {THEMES.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    role="radio"
                    aria-checked={theme === t.id}
                    className={`theme-card ${theme === t.id ? 'active' : ''}`}
                    onClick={() => pickTheme(t.id)}
                  >
                    {t.preview ? (
                      <span
                        className={`theme-preview ${t.preview.glass ? 'theme-preview--glass' : ''}`}
                        style={{ '--p-base': t.preview.base, '--p-surface': t.preview.surface, '--p-text': t.preview.text, '--p-muted': t.preview.muted }}
                      >
                        <span className="tp-side" />
                        <span className="tp-main"><span className="tp-line" /><span className="tp-line short" /><span className="tp-dot" /></span>
                      </span>
                    ) : (
                      <span className="theme-preview theme-preview--auto"><i className="ti ti-device-desktop" /></span>
                    )}
                    <span className="theme-card-name">
                      {t.label}
                      {theme === t.id && <i className="ti ti-check" />}
                    </span>
                    <span className="theme-card-note">{t.note}</span>
                  </button>
                ))}
              </div>
            </Card>

            <Card className="card-section" static>
              <div className="card-section-title">Accent Color</div>
              <div className="swatch-grid">
                {ACCENT_OPTIONS.map((c) => (
                  <button type="button" key={c.value} aria-pressed={accent === c.value} className={`swatch ${accent === c.value ? 'active' : ''}`} style={{ background: c.value }} onClick={() => pickAccent(c.value)}>
                    {accent === c.value && <i className="ti ti-check" />}
                    {c.name}
                  </button>
                ))}
              </div>
            </Card>
          </>}
          {key === 'navigation' && <>
            <Card className="card-section" static>
              <div className="card-section-title">Display</div>
              <div className="spread" style={{ marginBottom: 12 }}>
                <span className="body-text">Navigation</span>
                <div className="segmented">
                  <button disabled={savingNav} className={!bubbles ? 'active' : ''} aria-pressed={!bubbles} onClick={() => changeNavigation({ layout: 'sidebar' })}>Sidebar</button>
                  <button disabled={savingNav} className={bubbles ? 'active' : ''} aria-pressed={bubbles} onClick={() => changeNavigation({ layout: 'bubbles' })}>Top bubbles</button>
                </div>
              </div>
              {!bubbles && <div className="spread" style={{ marginBottom: 12 }}>
                <span className="body-text">Sidebar</span>
                <div className="segmented">
                  <button className={sidebar === 'full' ? 'active' : ''} onClick={() => setSidebarMode('full')}>Full</button>
                  <button className={sidebar === 'collapsed' ? 'active' : ''} onClick={() => setSidebarMode('collapsed')}>Collapsed</button>
                </div>
              </div>}
            </Card>
            <Card className="card-section" static>
              <div className="card-section-title">{bubbles ? 'Top sections' : 'Sidebar sections'}</div>
              <SidebarVisibility />
            </Card>
          </>}
          {key === 'widgets' && <Suspense fallback={<p className="body-text">Loading widgets…</p>}><WidgetSettings /></Suspense>}
          {key === 'connectors' && <>
            <Card className="card-section" static>
              <div className="card-section-title">
                <span>Connectors</span>
                <button className="btn btn--sm" onClick={() => setAddCustom({})}>
                  <i className="ti ti-plus" /> Add custom
                </button>
              </div>
              <p className="body-text" style={{ marginBottom: 12 }}>
                Attach the integrations you want. Keys are saved to your account and used only for your data.
              </p>

              {conns.map((c) => {
                const meta = knownMeta(c.type);
                const fields = meta?.fields || [{ key: 'url', label: 'URL', type: 'text' }, { key: 'key', label: 'Key / Token', type: 'password' }];
                return (
                  <div key={c.id} className="connector">
                    <div className="spread">
                      <div className="row">
                        <i className={`ti ${meta?.icon || 'ti-plug'}`} style={{ color: 'var(--accent-text)' }} />
                        <span style={{ color: 'var(--text-primary)', fontSize: 13 }}>{c.name}</span>
                      </div>
                      <div className="row">
                        <button type="button" role="switch" aria-checked={!!c.enabled} aria-label={c.name} className={`switch ${c.enabled ? 'on' : ''}`} onClick={() => toggleConnector(c.id)} />
                        {c.type === 'custom' && (
                          <button className="btn btn--ghost btn--icon" onClick={() => removeConnector(c.id)} title="Remove">
                            <i className="ti ti-trash" />
                          </button>
                        )}
                      </div>
                    </div>
                    {c.enabled && (
                      <div className="grid grid-2" style={{ marginTop: 10 }}>
                        {fields.map((f) => (
                          <div className="field" key={f.key} style={{ marginBottom: 0 }}>
                            <label className="field-label">{f.label}</label>
                            <input
                              className="input"
                              type={f.type}
                              placeholder={f.placeholder}
                              value={c.config?.[f.key] || ''}
                              onChange={(e) => setConnectorField(c.id, f.key, e.target.value)}
                              onBlur={() => persistConnectors(conns)}
                            />
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </Card>
          </>}
          {key === 'usage' && <AiUsage />}
          {key === 'data' && <>
            <Card className="card-section" static>
              <div className="card-section-title">Data</div>
              <div className="row gap-16" style={{ flexWrap: 'wrap' }}>
                <button className="btn" onClick={exportData}><i className="ti ti-download" /> Export Local Prefs</button>
                <button className="btn" onClick={() => fileRef.current?.click()}><i className="ti ti-upload" /> Import</button>
                <input ref={fileRef} type="file" accept=".json" hidden onChange={importData} />
                <button className="btn btn--danger" onClick={() => setResetOpen(true)} style={{ marginLeft: 'auto' }}>
                  <i className="ti ti-alert-triangle" /> Reset Local Prefs
                </button>
              </div>
            </Card>
          </>}
          {section && <Card className="card-section" static>
            {editors[key] && <Link className="btn btn--accent" to={settingsPath(section)}>{editors[key]} <i className="ti ti-arrow-up-right" /></Link>}
            {key !== 'employees' && <label className="spread body-text">Show in navigation
              <input type="checkbox" checked={shown} disabled={savingNav} onChange={() => saveTab('velvetMenuVisibility', { [sectionId]: !shown })} />
            </label>}
            {key !== 'drive' && <label className="spread body-text">Surface finish
              <select className="select" value={navigation?.['finish-' + key] || 'default'} disabled={savingNav}
                onChange={e => changeNavigation({ ['finish-' + key]: e.target.value })}>
                <option value="default">Use workspace setting</option><option value="glass">Glass</option><option value="solid">Solid</option>
              </select>
            </label>}
          </Card>}
          {key === 'health' && <NutritionSettings />}
          {key === 'inbox' && <Suspense fallback={<p role="status">Loading phone settings…</p>}><InboxPhoneSettings key={user.id} /></Suspense>}
          {key === 'socials' && <Suspense fallback={<p role="status">Loading accounts…</p>}><Socials manage /></Suspense>}
          {['businesses', 'projects', 'crm', 'employees'].includes(key) && <Card className="card-section" static>
            <div className="card-section-title">{key === 'businesses' ? 'Business details' : key === 'projects' ? 'Project details' : key === 'crm' ? 'CRM pages' : 'Employee profiles'}</div>
            {(key === 'employees' ? employeeProfiles(settings?.ui_preferences?.employees) : key === 'crm' ? crmBoards.rows : projects.rows.filter((row) => (row.kind === 'business') === (key === 'businesses'))).map(row =>
              <Link className="settings-detail" key={row.id} to={settingsPath(section, { pathname: '/' + key + '/' + row.id })}>
                {row.name || 'Untitled'} <i className="ti ti-chevron-right" />
              </Link>)}
            {section.indexTo && <Link className="btn btn--sm" to={section.indexTo}>Open {section.label}</Link>}
            {key === 'employees' && <p className="body-text">Use the + menu to create a new employee.</p>}
          </Card>}
        </section>
      </div>
      {addCustom && (
        <Modal
          title="Add Custom Connector"
          onClose={() => setAddCustom(null)}
          footer={<><button className="btn btn--ghost" onClick={() => setAddCustom(null)}>Cancel</button><button className="btn btn--accent" onClick={saveCustom}>Add</button></>}
        >
          <div className="field"><label className="field-label">Name</label><input className="input" value={addCustom.name || ''} onChange={(e) => setAddCustom({ ...addCustom, name: e.target.value })} placeholder="e.g. Slack webhook" autoFocus /></div>
          <div className="field"><label className="field-label">URL (optional)</label><input className="input" value={addCustom.url || ''} onChange={(e) => setAddCustom({ ...addCustom, url: e.target.value })} placeholder="https://…" /></div>
          <div className="field"><label className="field-label">Key / Token (optional)</label><input className="input" type="password" value={addCustom.key || ''} onChange={(e) => setAddCustom({ ...addCustom, key: e.target.value })} /></div>
        </Modal>
      )}

      {resetOpen && (
        <Modal
          title="Reset Local Preferences?"
          onClose={() => setResetOpen(false)}
          footer={<><button className="btn btn--ghost" onClick={() => setResetOpen(false)}>Cancel</button><button className="btn btn--danger" onClick={resetLocal}>Reset</button></>}
        >
          <p className="body-text">This clears local display preferences in this browser. Your account data in Supabase is not affected.</p>
        </Modal>
      )}
    </div>
  );
}
