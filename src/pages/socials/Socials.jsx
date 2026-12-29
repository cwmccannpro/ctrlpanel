import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import Card from '../../components/shared/Card.jsx';
import Spinner from '../../components/shared/Spinner.jsx';
import SocialPlatformSection from '../../components/SocialPlatformSection.jsx';
import SocialConnectionSetup from '../../components/SocialConnectionSetup.jsx';
import SocialAnalyticsOverview from '../../components/SocialAnalyticsOverview.jsx';
import { useAuth } from '../../components/AuthProvider.jsx';
import { useWorkspace } from '../../components/WorkspaceProvider.jsx';
import { personalAccounts } from '../../lib/channelAccounts.js';
import { socialApi } from '../../lib/api.js';
import { SOCIAL_FOLDER_PREFIX, socialSidebarFolders } from '../../lib/sidebarNavigation.js';
import { PLATFORMS, PLATFORM_LIST, accountLabel, socialSections } from '../../lib/socialPlatforms.js';

export default function Socials({ manage = false }) {
  const { socials: allSocials, projects } = useWorkspace();
  const socials = manage ? allSocials : personalAccounts(allSocials,projects.rows);
  const { settings, updateUiPreferences } = useAuth();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [notice, setNotice] = useState(null);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [setupPanel, setSetupPanel] = useState(null);
  const [savingFolders, setSavingFolders] = useState(false);
  const [folderError, setFolderError] = useState('');
  const folderPrefs = settings?.ui_preferences?.socialFolders;
  const folders = socialSidebarFolders(folderPrefs);

  useEffect(() => {
    const platform = PLATFORM_LIST.find(({ id }) => ['connected', 'error'].includes(params.get(id)));
    if (!platform) return;
    const failed = params.get(platform.id) === 'error';
    setNotice({ failed, platform: platform.id, text: failed
      ? params.get('message') || `Could not connect to ${platform.name}.`
      : `${platform.name} connected. Select an account to view its analytics.` });
    setParams({}, { replace: true });
  }, [params, setParams]);

  const connect = async platform => {
    setError('');
    setSetupPanel(null);
    try { await socialApi[platform].connect(); }
    catch (e) {
      if (e.setup) setSetupPanel({ platform, setup: e.setup });
      else setError(e.message || 'Could not start sign-in.');
    }
  };
  const check = async () => {
    setBusy('check');
    try {
      await socials.reload();
      setSetupPanel(current => current && { platform: current.platform });
    } finally { setBusy(''); }
  };
  const rename = async (platform, account, apply) => {
    const next = prompt('Rename account', accountLabel(platform, account));
    if (next === null) return;
    setError('');
    try { await apply(account.id, next); }
    catch (e) { setError(e.message || 'Could not rename this account.'); }
  };
  const disconnect = async (platform, account, apply) => {
    if (!confirm(`Disconnect "${accountLabel(platform, account)}"?`)) return;
    setBusy('disconnect');
    setError('');
    try { await apply(account.id); }
    catch (e) { setError(e.message || 'Could not disconnect this account.'); }
    finally { setBusy(''); }
  };

  const saveFolders = async (patch) => {
    setSavingFolders(true);
    setFolderError('');
    try { await updateUiPreferences('socialFolders', patch); }
    catch (e) { setFolderError(e.message || 'Could not save sidebar folders.'); }
    finally { setSavingFolders(false); }
  };
  const editFolder = (folder) => {
    const name = prompt(folder ? 'Rename sidebar folder' : 'New sidebar folder name', folder?.label || '')?.trim();
    if (!name || name === folder?.label) return;
    if (folders.some(item => item.id !== folder?.id && item.label.toLowerCase() === name.toLowerCase())) {
      setFolderError('A folder with that name already exists.');
      return;
    }
    saveFolders({ [folder?.id || `${SOCIAL_FOLDER_PREFIX}${crypto.randomUUID()}`]: name });
  };
  const deleteFolder = (folder) => {
    if (confirm(`Delete “${folder.label}”? Its accounts will move to the top level of Socials.`)) saveFolders({ [folder.id]: null });
  };
  const renderFolderPicker = (platform, account) => {
    if (!folders.length) return null;
    const to = PLATFORMS[platform].path(account.id);
    const current = folders.some(folder => folder.id === folderPrefs?.[to]) ? folderPrefs[to] : '';
    return <label className="social-folder-picker">
      <span className="list-row-meta">Sidebar folder</span>
      <select className="input" aria-label={`Sidebar folder for ${accountLabel(platform, account)}`} value={current}
        disabled={savingFolders} onChange={(event) => saveFolders({ [to]: event.target.value || null })}>
        <option value="">Top level</option>
        {folders.map(folder => <option key={folder.id} value={folder.id}>{folder.label}</option>)}
      </select>
    </label>;
  };

  const platforms = PLATFORM_LIST.map(meta => ({
    meta, state: meta.id === 'youtube' ? { ...socials, accounts: socials.channels } : socials[meta.id],
  }));
  const total = socialSections(socials).length;
  const selected = platforms.find(({ meta }) => meta.id === setupPanel?.platform);

  return (
    <div className="fade-in">
      {!manage && <div className="page-header"><h1 className="page-title">Socials</h1></div>}

      {notice && <Card className={`yt-notice ${notice.failed ? 'is-error' : ''}`} static>
        <i className={`ti ${notice.failed ? 'ti-alert-triangle' : 'ti-circle-check'}`} aria-hidden="true" />
        <span role={notice.failed ? 'alert' : 'status'}>{notice.text}</span>
        {notice.failed && <button className="btn btn--sm" onClick={() => setSetupPanel({ platform: notice.platform })}>Connection setup</button>}
        <button className="btn btn--ghost btn--icon" onClick={() => setNotice(null)} aria-label="Dismiss"><i className="ti ti-x" aria-hidden="true" /></button>
      </Card>}

      <div className="social-sections">
        {(manage || !total || selected) && <Card className="card-section" static>
          <h2 className="social-overview-title">Connect an account</h2>
          <div className="social-connect-options">
            {platforms.filter(({state})=>state.ready).map(({meta}) => (
              <button key={meta.id} className="btn social-connect-button"
                onClick={() => connect(meta.id)}>
                <i className={`ti ${meta.icon}`} aria-hidden="true" />
                <span>{`Sign in with ${meta.name}`}
                  {meta.id === 'instagram' && <small>Business or Creator</small>}
                </span>
              </button>
            ))}
          </div>
          {socials.loaded && !platforms.some(({state})=>state.ready) && <p>No social connections are available yet.</p>}
          {error && <p className="social-connect-error" role="alert">{error}</p>}
          {selected && <SocialConnectionSetup key={selected.meta.id} platform={selected.meta.id}
            setup={setupPanel.setup || selected.state.setup} error={setupPanel.setup ? '' : selected.state.error}
            onRetry={check} busy={Boolean(busy)} onClose={() => setSetupPanel(null)} />}
        </Card>}
        {manage && <Card className="card-section" static>
          <div className="spread social-folder-row">
            <h2 className="social-overview-title">Sidebar folders</h2>
            <button className="btn btn--sm" onClick={() => editFolder()} disabled={!settings || savingFolders}>
              <i className="ti ti-folder-plus" aria-hidden="true" /> New folder
            </button>
          </div>
          {folders.length > 0 && <ul className="social-folder-list">
            {folders.map(folder => <li key={folder.id} className="spread social-folder-row">
              <span className="nav-folder-label" title={folder.label}><i className="ti ti-folder" aria-hidden="true" /> {folder.label}</span>
              <div className="row">
                <button className="btn btn--ghost btn--icon" onClick={() => editFolder(folder)} disabled={savingFolders} aria-label={`Rename ${folder.label}`} title="Rename folder"><i className="ti ti-pencil" aria-hidden="true" /></button>
                <button className="btn btn--ghost btn--icon" onClick={() => deleteFolder(folder)} disabled={savingFolders} aria-label={`Delete ${folder.label}`} title="Delete folder"><i className="ti ti-trash" aria-hidden="true" /></button>
              </div>
            </li>)}
          </ul>}
          {savingFolders && <p className="list-row-meta" role="status">Saving sidebar folders…</p>}
          {folderError && <p className="social-connect-error" role="alert">{folderError}</p>}
        </Card>}
        {!socials.loaded ? <div className="placeholder" style={{ minHeight: 200 }}><Spinner large /></div> : total > 0 && <>
          <section aria-labelledby="connected-social-accounts">
            <h2 className="social-overview-title" id="connected-social-accounts">Connected accounts</h2>
            {platforms.filter(({ state }) => state.accounts.length).map(({ meta, state }) =>
              <SocialPlatformSection key={meta.id} platform={meta.id} accounts={state.accounts} ready={state.ready} busy={Boolean(busy)}
                renderFolderPicker={manage ? account => renderFolderPicker(meta.id, account) : null}
                onConnect={() => connect(meta.id)} onOpen={a => navigate(meta.path(a.id))}
                onRename={a => rename(meta.id, a, state.rename)}
                onDisconnect={a => disconnect(meta.id, a, state.disconnect)} />)}
          </section>
          {!manage && <SocialAnalyticsOverview socials={socials} />}
        </>}
      </div>
    </div>
  );
}
