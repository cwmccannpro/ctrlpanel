import { useCallback, useState } from 'react';
import { DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors } from '@dnd-kit/core';
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import Modal from './shared/Modal.jsx';
import PinIcon from './PinIcon.jsx';
import { useAuth } from './AuthProvider.jsx';
import { MAX_PINS, PIN_PRESETS, pinName, pinUrl, pinnedLinks } from '../lib/pinnedLinks.js';

const bare = url => pinUrl(url).replace('://www.', '://');
const line = () => ({ id: crypto.randomUUID(), line: true });

function Row({ item, full, onChange, onRemove, onLine }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: item.id });
  const name = item.line ? 'line' : item.label || pinName(pinUrl(item.url));
  return <div className={'pin-edit-row' + (item.line ? ' is-line' : '') + (isDragging ? ' is-dragging' : '')}
    ref={setNodeRef} style={{ transform: CSS.Translate.toString(transform), transition }}>
    <button className="btn btn--ghost btn--icon pin-grip" type="button" ref={setActivatorNodeRef} {...attributes} {...listeners}
      aria-label={`Move ${name}`} title="Drag to move"><i className="ti ti-grip-vertical" aria-hidden="true" /></button>
    {item.line ? <span className="pin-edit-line"><span>Line</span></span> : <>
      <span className="pin-edit-icon"><PinIcon item={{ url: pinUrl(item.url), label: name || '?' }} /></span>
      <input className="input pin-edit-name" value={item.label} maxLength={60} aria-label={`Name for ${name}`}
        placeholder={name} onChange={e => onChange({ label: e.target.value })} />
      <input className="input" value={item.url} aria-label={`Address for ${name}`} aria-invalid={!pinUrl(item.url)}
        onChange={e => onChange({ url: e.target.value })} />
      <button className="btn btn--ghost btn--icon" type="button" disabled={full} onClick={onLine}
        aria-label={`Add a line after ${name}`} title="Add a line after this"><i className="ti ti-separator-vertical" aria-hidden="true" /></button>
    </>}
    <button className="btn btn--ghost btn--icon" type="button" onClick={onRemove} aria-label={`Remove ${name}`} title="Remove">
      <i className="ti ti-x" aria-hidden="true" /></button>
  </div>;
}

export default function PinnedLinksEditor({ items, names, onClose }) {
  const { updateUiPreferences } = useAuth();
  const [draft, setDraft] = useState(items);
  const [showNames, setShowNames] = useState(names);
  const [address, setAddress] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );
  const close = useCallback(() => { if (!saving) onClose(); }, [saving, onClose]);
  const full = draft.length >= MAX_PINS;
  const used = new Set(draft.map(item => item.url && bare(item.url)));
  const presets = PIN_PRESETS.filter(preset => !used.has(bare(preset.url)));

  const add = item => { setError(''); setDraft(current => [...current, { id: crypto.randomUUID(), ...item }]); };
  function addAddress(event) {
    event.preventDefault();
    const url = pinUrl(address);
    if (!url) { setError('Enter a website address, such as linkedin.com.'); return; }
    add({ url, label: pinName(url) });
    setAddress('');
  }
  function dragEnd({ active, over }) {
    if (!over || active.id === over.id) return;
    setDraft(current => arrayMove(current, current.findIndex(i => i.id === active.id), current.findIndex(i => i.id === over.id)));
  }
  async function save() {
    let next = draft;
    if (address.trim()) {
      const url = pinUrl(address);
      if (!url) { setError('Enter a website address, such as linkedin.com.'); return; }
      if (!full) next = [...draft, { id: crypto.randomUUID(), url, label: pinName(url) }];
    }
    const broken = next.find(item => !item.line && !pinUrl(item.url));
    if (broken) { setError(`Check the address for ${broken.label || 'the link without a name'}.`); return; }
    setSaving(true);
    setError('');
    try {
      await updateUiPreferences('topbar', pinnedLinks({ items: next, names: showNames }));
      onClose();
    } catch (reason) {
      setError(`Couldn’t save your links: ${reason.message}`);
      setSaving(false);
    }
  }

  return <Modal title="Pinned links" onClose={close} className="pin-editor" footer={<>
    <button className="btn btn--ghost" type="button" disabled={saving} onClick={close}>Cancel</button>
    <button className="btn btn--accent" type="button" disabled={saving} onClick={save}>{saving ? 'Saving…' : 'Save'}</button>
  </>}>
    <form className="pin-add" onSubmit={addAddress}>
      <input className="input" autoFocus inputMode="url" autoCapitalize="none" autoCorrect="off" value={address} disabled={full}
        placeholder="Paste any website address" aria-label="Website address" onChange={e => setAddress(e.target.value)} />
      <button className="btn" disabled={full || !address.trim()}>Add</button>
      <button className="btn" type="button" disabled={full} onClick={() => add(line())}><i className="ti ti-separator-vertical" aria-hidden="true" /> Line</button>
    </form>
    {!full && presets.length > 0 && <div className="pin-presets" aria-label="Quick add">
      {presets.map(preset => <button key={preset.url} type="button" onClick={() => add(preset)} aria-label={`Add ${preset.label}`}>
        <PinIcon item={preset} />{preset.label}</button>)}
    </div>}
    {full && <p className="body-text">That’s the limit of {MAX_PINS}. Remove one to add another.</p>}
    {draft.length === 0
      ? <p className="pin-edit-empty">Pick a site above or paste an address. Then drag to arrange, and add lines to group them.</p>
      : <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={dragEnd}>
        <SortableContext items={draft.map(item => item.id)} strategy={verticalListSortingStrategy}>
          <div className="pin-edit-list">
            {draft.map((item, index) => <Row key={item.id} item={item} full={full}
              onChange={patch => setDraft(current => current.map(entry => entry.id === item.id ? { ...entry, ...patch } : entry))}
              onRemove={() => setDraft(current => current.filter(entry => entry.id !== item.id))}
              onLine={() => setDraft(current => [...current.slice(0, index + 1), line(), ...current.slice(index + 1)])} />)}
          </div>
        </SortableContext>
      </DndContext>}
    <label className="pin-names"><input type="checkbox" checked={showNames} onChange={e => setShowNames(e.target.checked)} /> Show names beside the icons</label>
    {error && <p className="text-red" role="alert">{error}</p>}
  </Modal>;
}
