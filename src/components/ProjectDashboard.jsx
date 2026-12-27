import useSectionSettings from '../lib/useSectionSettings.js';
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { DndContext, KeyboardSensor, PointerSensor, closestCenter, useDroppable, useSensor, useSensors } from '@dnd-kit/core';
import GlassLens from './GlassLens.jsx';
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { useAuth } from './AuthProvider.jsx';
import { useWorkspace } from './WorkspaceProvider.jsx';
import { useToast } from './Toaster.jsx';
import ProjectCrmPriority from './ProjectCrmPriority.jsx';
import ServiceLinks from './ServiceLinks.jsx';
import ProjectCharter from './ProjectCharter.jsx';
import ProjectTasks from './ProjectTasks.jsx';
import ProjectActivity from './projects/ProjectActivity.jsx';
import ProjectComingUp from './projects/ProjectComingUp.jsx';
import ProjectBusinessWidget from './business/ProjectBusinessWidget.jsx';
import ChannelTab from './business/ChannelTab.jsx';
import { columnsOf } from '../lib/boards.js';
import { KANBAN_COLUMNS } from '../lib/mockData.js';
import { queryTable } from '../lib/supabase.js';
import { workspacePath } from '../lib/projectRoutes.js';
import { KINDS } from '../lib/projectKinds.js';
import { ownBoard } from '../lib/links.js';
import {
  MAIN_PREFIX, MAX_COLUMNS, MAX_PROJECT_WIDGET_HEIGHT, MIN_PROJECT_WIDGET_HEIGHT, PROJECT_WIDGETS,
  addProjectColumn, addProjectWidget, availableProjectWidgets, defaultProjectLayout, isMainWidget, moveProjectWidget,
  removeProjectColumn, resolveProjectLayout, serializeProjectLayout, setProjectWidth, updateProjectWidget, widgetFits,
} from '../lib/projectDashboard.js';

const ProjectMainWidget = lazy(() => import('./ProjectMainWidget.jsx'));
const EMPTY_SERVICES = [];

function ContextNotes({ project }) {
  const [result, setResult] = useState(null);
  useEffect(() => {
    let active = true;
    queryTable('knowledge_notes', {
      select: 'id,title,pinned',
      filters: { project_id: project.id },
      order: 'updated_at',
      limit: 6,
    }).then(({ data, error }) => {
      if (active) setResult({ rows: data || [], error });
    }).catch((error) => { if (active) setResult({ rows: [], error }); });
    return () => { active = false; };
  }, [project.id]);

  const path = workspacePath(project, 'context');
  return <>
    {!result ? <p className="project-widget-empty">Loading notes…</p>
      : result.error ? <p className="project-error" role="alert">{result.error.message}</p>
        : result.rows.length ? <ul className="project-widget-list">
          {result.rows.map((note) => <li key={note.id}>
            <Link to={`${path}?note=${note.id}`}>{note.pinned && <i className="ti ti-pin" />} {note.title}</Link>
          </li>)}
        </ul> : <p className="project-widget-empty">No project notes yet.</p>}
    <Link className="project-widget-link" to={path}>Open Context<i className="ti ti-arrow-right" /></Link>
  </>;
}

function widgetContent(item, { project, patch, taskBoard, onCfg }) {
  if (isMainWidget(item.id)) {
    return <Suspense fallback={<p className="project-widget-empty">Loading…</p>}>
      <ProjectMainWidget id={item.id.slice(MAIN_PREFIX.length)} cfg={item.cfg} onCfg={onCfg} />
    </Suspense>;
  }
  switch (item.id) {
    case 'crm': return <ProjectCrmPriority project={project} />;
    case 'tasks': return taskBoard
      ? <ProjectTasks key={`${taskBoard.id}:${project.todo_column_name}`} board={taskBoard} column={project.todo_column_name} whole={Boolean(ownBoard(project, [taskBoard]))} />
      : <p className="project-widget-empty">No task list linked. Link one in project settings.</p>;
    case 'coming': return <ProjectComingUp project={project} />;
    case 'services': return <ServiceLinks value={project.service_links || EMPTY_SERVICES} onChange={(links) => patch({ service_links: links })} />;
    case 'charter': return <ProjectCharter value={project.charter} onSave={(charter) => patch({ charter })} />;
    case 'context': return <ContextNotes project={project} />;
    case 'activity': return <ProjectActivity project={project} />;
    case 'channel': return <ChannelTab project={project} patch={patch} compact />;
    case 'numbers': case 'needs': case 'pipeline': case 'leads': case 'reviews': case 'automations':
      return <ProjectBusinessWidget project={project} widget={item.id} />;
    case 'canvas': return <>
      {project.excalidraw_preview
        ? <img className="rollup-thumb" src={project.excalidraw_preview} alt="Project canvas preview" />
        : <p className="project-widget-empty">The canvas is empty.</p>}
      <Link className="project-widget-link" to={workspacePath(project, 'excalidraw')}>Open Excalidraw<i className="ti ti-arrow-right" /></Link>
    </>;
    default: return null;
  }
}

function Widget({ item, def, editing, column, columns, onChange, ctx }) {
  const { title, icon } = def;
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: item.uid, disabled: !editing });
  const start = useRef(null);
  const currentHeight = (element) => element.closest('.project-widget').getBoundingClientRect().height;
  const resize = (h) => onChange.update(item.uid, { h });
  function resizeByKey(event) {
    const amount = event.shiftKey ? 48 : 12;
    const value = item.h ?? currentHeight(event.currentTarget);
    switch (event.key) {
      case 'ArrowUp': resize(value - amount); break;
      case 'ArrowDown': resize(value + amount); break;
      case 'Home': resize(MIN_PROJECT_WIDGET_HEIGHT); break;
      case 'End': resize(MAX_PROJECT_WIDGET_HEIGHT); break;
      case 'Delete': resize(null); break;
      default: return;
    }
    event.preventDefault();
  }
  return <section className={`project-widget project-widget--${item.id.replace(':', '-')}${isDragging ? ' drag-lens' : ''}`} ref={setNodeRef} data-resized={item.h != null}
    style={{ height: item.h ?? undefined, transform: CSS.Transform.toString(transform), transition, zIndex: isDragging ? 2 : undefined }}>
    {isDragging && <GlassLens />}
    <header className="project-widget-title">
      <h2><i className={`ti ${icon}`} aria-hidden="true" />{title}</h2>
      {editing && <div className="project-widget-tools">
        <button className="btn btn--ghost btn--icon" type="button" ref={setActivatorNodeRef} {...attributes} {...listeners} aria-label={`Reorder ${title}`} title="Drag to move"><i className="ti ti-grip-vertical" /></button>
        {column > 0 && <button className="btn btn--ghost btn--icon" type="button" onClick={() => onChange.move(item.uid, column - 1)} aria-label={`Move ${title} left`} title="Move left"><i className="ti ti-arrow-left" /></button>}
        {column < columns - 1 && <button className="btn btn--ghost btn--icon" type="button" onClick={() => onChange.move(item.uid, column + 1)} aria-label={`Move ${title} right`} title="Move right"><i className="ti ti-arrow-right" /></button>}
        <button className="btn btn--ghost btn--icon" type="button" onClick={() => onChange.move(item.uid, null)} aria-label={`Remove ${title}`} title="Remove"><i className="ti ti-x" /></button>
      </div>}
    </header>
    <div className="project-widget-content" inert={editing ? '' : undefined}>
      {widgetContent(item, { ...ctx, onCfg: (cfgPatch) => onChange.cfg(item.uid, cfgPatch) })}
    </div>
    {editing && <div className="project-widget-resize" role="separator" aria-orientation="horizontal" tabIndex={0}
      aria-label={`Resize ${title}`} aria-valuemin={MIN_PROJECT_WIDGET_HEIGHT} aria-valuemax={MAX_PROJECT_WIDGET_HEIGHT}
      aria-valuenow={item.h ?? MIN_PROJECT_WIDGET_HEIGHT} aria-valuetext={item.h == null ? 'Automatic height' : `${item.h} pixels`}
      title="Drag or use arrow keys to resize. Double-click to reset."
      onKeyDown={resizeByKey} onDoubleClick={() => resize(null)}
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        start.current = { y: event.clientY, height: currentHeight(event.currentTarget) };
        event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onPointerMove={(event) => { if (start.current) resize(start.current.height + event.clientY - start.current.y); }}
      onLostPointerCapture={() => { start.current = null; }}
    />}
  </section>;
}

function Column({ index, items, width, count, editing, defs, onChange, onAdd, ctx }) {
  const { setNodeRef, isOver } = useDroppable({ id: `pcol-${index}`, disabled: !editing });
  return <div className="project-widgets-column" ref={setNodeRef} data-drop={isOver}>
    {editing && <div className="project-column-tools">
      <button type="button" className="btn btn--ghost btn--icon btn--xs" disabled={width <= 1} onClick={() => onChange.width(index, width - 0.5)} aria-label="Narrower" title="Narrower"><i className="ti ti-minus" /></button>
      <span className="list-row-meta">Width {width}</span>
      <button type="button" className="btn btn--ghost btn--icon btn--xs" disabled={width >= 4} onClick={() => onChange.width(index, width + 0.5)} aria-label="Wider" title="Wider"><i className="ti ti-plus" /></button>
      {count > 1 && <button type="button" className="btn btn--ghost btn--icon btn--xs" onClick={() => onChange.removeColumn(index)} aria-label="Remove column" title="Remove column (its widgets move next door)"><i className="ti ti-trash" /></button>}
    </div>}
    <SortableContext items={items.map((it) => it.uid)} strategy={verticalListSortingStrategy}>
      {items.map((item) => defs(item.id) && <Widget key={item.uid} item={item} def={defs(item.id)} editing={editing} column={index} columns={count} onChange={onChange} ctx={ctx} />)}
    </SortableContext>
    {editing && !items.length && <div className="project-widgets-drop">Drop a widget here</div>}
    {editing && <button type="button" className="btn btn--ghost project-widget-add" onClick={() => onAdd(index)}><i className="ti ti-plus" aria-hidden="true" /> Add widget</button>}
  </div>;
}

function Picker({ column, project, layout, mainWidgets, onPick, onClose }) {
  const [query, setQuery] = useState('');
  const match = (w) => !query || `${w.title} ${w.description}`.toLowerCase().includes(query.toLowerCase());
  const own = availableProjectWidgets(layout, project).map((id) => ({ id, ...PROJECT_WIDGETS[id] })).filter(match);
  const groups = [...new Set(own.map((w) => w.group))].map((group) => [group, own.filter((w) => w.group === group)]);
  const main = (mainWidgets || []).filter(match);
  const mainGroups = [...new Set(main.map((w) => w.group))].map((group) => [`Dashboard · ${group}`, main.map((w) => ({ ...w, id: MAIN_PREFIX + w.id })).filter((w) => w.group === group)]);
  return <div className="project-picker" role="dialog" aria-label="Add widget">
    <div className="project-picker-head">
      <input className="input" autoFocus type="search" placeholder="Search widgets" value={query} onChange={(event) => setQuery(event.target.value)}
        onKeyDown={(event) => { if (event.key === 'Escape') onClose(); }} />
      <button type="button" className="btn btn--ghost btn--icon" onClick={onClose} aria-label="Close"><i className="ti ti-x" /></button>
    </div>
    {[...groups, ...mainGroups].map(([group, widgets]) => widgets.length > 0 && <div key={group} className="project-picker-group">
      <h3>{group}</h3>
      {widgets.map((w) => <button key={w.id} type="button" className="project-picker-item" onClick={() => onPick(w.id, column)}>
        <i className={`ti ${w.icon}`} aria-hidden="true" />
        <span><strong>{w.title}</strong><small>{w.description}</small></span>
      </button>)}
    </div>)}
    {!mainWidgets && <p className="list-row-meta">Loading dashboard widgets…</p>}
  </div>;
}

/**
 * The project dashboard. Works like the main dashboard: Customize, then add widgets (this
 * project's own or any main-dashboard widget), drag them between up to four columns, size
 * columns and heights. A layout can be kept for this project or used for every project of
 * its kind (every business, every channel…).
 */
export default function ProjectDashboard({ project, patch }) {
  const { settings, updateUiPreferences, user } = useAuth();
  const { todoBoards } = useWorkspace();
  const toast = useToast();
  const kind = project.kind || 'project';
  const boards = todoBoards.rows.filter((board) => board.user_id === user?.id && !String(board.id).startsWith('tmp-'));
  const taskBoard = boards.find((board) => board.id === project.todo_board_id && columnsOf(board, KANBAN_COLUMNS).includes(project.todo_column_name));
  const preference = `projectDashboard-${project.id}`;
  const resolved = useMemo(() => resolveProjectLayout(settings?.ui_preferences, project), [settings?.ui_preferences, project]);
  const [draft, setDraft] = useState(null);
  const [picker, setPicker] = useState(null); // column index
  const [mainWidgets, setMainWidgets] = useState(null);
  const [saving, setSaving] = useState(false);
  const editing = Boolean(draft);
  const layout = draft || resolved.layout;
  useSectionSettings('layout', setDraft, resolved.layout);

  // The main dashboard's widget list only downloads once someone customizes.
  useEffect(() => {
    if (!editing || mainWidgets) return;
    import('./ProjectMainWidget.jsx').then((m) => setMainWidgets(m.MAIN_WIDGETS)).catch(() => setMainWidgets([]));
  }, [editing, mainWidgets]);

  const mainDefs = useMemo(() => new Map((mainWidgets || []).map((w) => [MAIN_PREFIX + w.id, w])), [mainWidgets]);
  const defs = (id) => (isMainWidget(id) ? mainDefs.get(id) || { title: 'Dashboard widget', icon: 'ti-layout-dashboard' } : PROJECT_WIDGETS[id]);
  const visible = layout.columns.map((col) => col.filter((it) => widgetFits(it.id, project)));
  const edit = (fn) => setDraft((current) => (current ? fn(current) : current));
  // Widget settings (folds, ranges…) save straight away outside Customize, like the main dashboard.
  const saveNow = (next) => updateUiPreferences(preference, serializeProjectLayout(next))
    .catch(() => toast({ tone: 'error', message: 'Could not save the dashboard.' }));
  const onChange = {
    move: (uid, column, before) => edit((l) => moveProjectWidget(l, uid, column, before)),
    update: (uid, p) => edit((l) => updateProjectWidget(l, uid, p)),
    cfg: (uid, cfgPatch) => {
      const apply = (l) => updateProjectWidget(l, uid, { cfg: { ...l.columns.flat().find((it) => it.uid === uid)?.cfg, ...cfgPatch } });
      if (draft) edit(apply); else saveNow(apply(layout));
    },
    width: (index, value) => edit((l) => setProjectWidth(l, index, value)),
    removeColumn: (index) => edit((l) => removeProjectColumn(l, index)),
  };
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  function dragEnd({ active, over }) {
    if (!over || active.id === over.id) return;
    const overColumn = String(over.id).startsWith('pcol-') ? Number(String(over.id).slice(5))
      : layout.columns.findIndex((col) => col.some((it) => it.uid === over.id));
    if (overColumn >= 0) onChange.move(active.id, overColumn, String(over.id).startsWith('pcol-') ? undefined : over.id);
  }

  async function save(asTemplate = false) {
    setSaving(true);
    try {
      const payload = serializeProjectLayout(draft);
      await updateUiPreferences(preference, payload);
      if (asTemplate) await updateUiPreferences(`projectDashboard-default-${kind}`, payload);
      setDraft(null);
      setPicker(null);
      if (asTemplate) toast(`Saved. New ${KINDS[kind].plural.toLowerCase()} start with this layout.`);
    } catch (reason) {
      toast({ tone: 'error', message: reason.message || 'Could not save the dashboard.' });
    } finally {
      setSaving(false);
    }
  }

  const empty = visible.every((col) => !col.length);
  return <section className={`project-dashboard${editing ? ' is-editing' : ''}`} aria-label="Project dashboard">
    {editing ? <div className="project-dashboard-toolbar">
      {layout.columns.length < MAX_COLUMNS && <button className="btn btn--ghost" disabled={saving} onClick={() => edit(addProjectColumn)}><i className="ti ti-columns-3" /> Add column</button>}
      <button className="btn btn--ghost" disabled={saving} onClick={() => setDraft(defaultProjectLayout(kind))}>Reset</button>
      <button className="btn btn--ghost" disabled={saving} onClick={() => { setDraft(null); setPicker(null); }}>Cancel</button>
      <button className="btn btn--ghost" disabled={saving} onClick={() => save(true)} title={`New and untouched ${KINDS[kind].plural.toLowerCase()} use this layout`}>
        Use for every {KINDS[kind].label.toLowerCase()}
      </button>
      <button className="btn btn--accent" disabled={saving} onClick={() => save(false)}>{saving ? 'Saving…' : 'Done'}</button>
    </div> : <button type="button" className="btn btn--ghost btn--icon project-dashboard-customize" onClick={() => setDraft(resolved.layout)}
      aria-label="Customize dashboard" title="Customize dashboard"><i className="ti ti-adjustments-horizontal" /></button>}
    {picker != null && <Picker column={picker} project={project} layout={layout} mainWidgets={mainWidgets}
      onClose={() => setPicker(null)}
      onPick={(id, column) => { edit((l) => addProjectWidget(l, id, column)); setPicker(null); }} />}
    {!editing && empty && <div className="placeholder">
      <i className="ti ti-layout-dashboard" />
      <h2>Nothing on this dashboard</h2>
      <button className="btn btn--accent" onClick={() => setDraft(resolved.layout)}>Customize</button>
    </div>}
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={dragEnd}>
      <div className="project-widgets" data-count={layout.columns.length}
        style={{ '--pcols': visible.map((items, i) => (editing || items.length ? `minmax(0, ${layout.widths[i]}fr)` : null)).filter(Boolean).join(' ') || 'minmax(0, 1fr)' }}>
        {visible.map((items, index) => (editing || items.length > 0) && <Column key={index} index={index} items={items}
          width={layout.widths[index]} count={layout.columns.length} editing={editing} defs={defs} onChange={onChange}
          onAdd={setPicker} ctx={{ project, patch, taskBoard }} />)}
      </div>
    </DndContext>
  </section>;
}
