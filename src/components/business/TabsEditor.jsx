import { useState } from 'react';
import { useToast } from '../Toaster.jsx';
import Modal from '../shared/Modal.jsx';
import { MAX_TABS, MAX_TAB_LABEL, describeTab, hasTab, moveTab, newLinkId, tabUrl } from '../../lib/businessTabs.js';
import '../../styles/business.css';

/** Which tabs a venture shows: add, remove, rename, reorder, and add links as tabs. `onSave(tabs, asDefault)` stores them. */
export default function TabsEditor({ project, initial, types, defaultLabel, defaultSaved, emptyText, onSave, onClose }) {
  const toast = useToast();
  const [tabs, setTabs] = useState(initial);
  const [link, setLink] = useState({ label: '', url: '' });
  const [asDefault, setAsDefault] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const unused = Object.values(types).filter((tab) => !hasTab(tabs, tab.id));
  const full = tabs.length >= MAX_TABS;
  const rename = (id, label) => setTabs((list) => list.map((tab) => (tab.id === id ? { ...tab, label } : tab)));

  function addLink(event) {
    event.preventDefault();
    const url = tabUrl(link.url);
    if (!url) { setError('Enter a web address, like https://example.com.'); return; }
    setTabs((list) => [...list, { id: newLinkId(), label: link.label.trim() || new URL(url).hostname.replace(/^www\./, '').slice(0, MAX_TAB_LABEL), url }]);
    setLink({ label: '', url: '' });
    setError('');
  }

  async function save() {
    setSaving(true);
    setError('');
    try {
      await onSave(tabs, asDefault);
      toast(asDefault ? defaultSaved : 'Tabs saved');
      onClose();
    } catch (reason) {
      setError(reason.message);
      setSaving(false);
    }
  }

  const close = () => { if (!saving) onClose(); };
  return (
    <Modal title={`Tabs for ${project.name}`} className="biz-tabs-modal" onClose={close} footer={<>
      <button type="button" className="btn btn--ghost" disabled={saving} onClick={close}>Cancel</button>
      <button type="button" className="btn btn--accent" disabled={saving} onClick={save}>{saving ? 'Saving…' : 'Save tabs'}</button>
    </>}>
      <div className="biz-tabs-editor" inert={saving ? '' : undefined}>
        {tabs.length === 0 && <p className="biz-empty">{emptyText}</p>}
        <ol className="biz-tab-list">
          {tabs.map((tab, index) => {
            const { label, icon, href } = describeTab(tab, types);
            const fallback = types[tab.id]?.label;
            return (
              <li key={tab.id}>
                <i className={`ti ${icon}`} aria-hidden="true" title={href} />
                <input className="input" value={tab.label ?? fallback} placeholder={fallback || 'Link'} maxLength={MAX_TAB_LABEL} aria-label={`Name of the ${fallback || label} tab`}
                  onChange={(event) => rename(tab.id, event.target.value)} />
                <button type="button" className="btn btn--ghost btn--icon" disabled={index === 0} aria-label={`Move ${label} up`} onClick={() => setTabs(moveTab(tabs, index, -1))}><i className="ti ti-chevron-up" aria-hidden="true" /></button>
                <button type="button" className="btn btn--ghost btn--icon" disabled={index === tabs.length - 1} aria-label={`Move ${label} down`} onClick={() => setTabs(moveTab(tabs, index, 1))}><i className="ti ti-chevron-down" aria-hidden="true" /></button>
                <button type="button" className="btn btn--ghost btn--icon" aria-label={`Remove ${label}`} onClick={() => setTabs(tabs.filter((other) => other.id !== tab.id))}><i className="ti ti-x" aria-hidden="true" /></button>
              </li>
            );
          })}
        </ol>
        {unused.length > 0 && (
          <div className="biz-tab-add" role="group" aria-label="Add a tab">
            {unused.map((tab) => (
              <button key={tab.id} type="button" className="chip" title={tab.blurb} disabled={full} onClick={() => setTabs([...tabs, { id: tab.id }])}>
                <i className="ti ti-plus" aria-hidden="true" />{tab.label}
              </button>
            ))}
          </div>
        )}
        <form className="biz-tab-link" onSubmit={addLink}>
          <input className="input" value={link.label} maxLength={MAX_TAB_LABEL} placeholder="Link name" aria-label="Link name" onChange={(event) => setLink({ ...link, label: event.target.value })} />
          <input className="input" value={link.url} placeholder="https://…" aria-label="Link address" onChange={(event) => setLink({ ...link, url: event.target.value })} />
          <button type="submit" className="btn" disabled={!link.url.trim() || full}>Add link</button>
        </form>
        <p className="biz-muted">Removing a tab only hides it. Nothing is deleted.</p>
        {defaultLabel && <label className="biz-check"><input type="checkbox" checked={asDefault} onChange={(event) => setAsDefault(event.target.checked)} /> {defaultLabel}</label>}
        {error && <p className="project-error" role="alert">{error}</p>}
      </div>
    </Modal>
  );
}
