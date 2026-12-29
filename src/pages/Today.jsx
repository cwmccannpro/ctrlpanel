import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../components/AuthProvider.jsx';
import { useWorkspace } from '../components/WorkspaceProvider.jsx';
import { useToast } from '../components/Toaster.jsx';
import { useTaskPlannerFor } from '../lib/useTaskPlanner.js';
import { useTaskDragSource } from '../lib/useTaskDragSource.js';
import { notifyDataChanged, useCrud, useRows } from '../lib/useData.js';
import { addBusinessTask, saveRow, useBusinessData } from '../lib/businessStore.js';
import { needsAttention } from '../lib/business.js';
import { dayKey } from '../lib/helpers.js';
import { DEFAULT_MINS, findFreeSlot } from '../lib/taskBlocks.js';
import { addDays, morningPlan, todayActions, tomorrowMorning } from '../lib/todayActions.js';
import { workspacePath } from '../lib/projectRoutes.js';
import { insert, remove, saveContextPage } from '../lib/supabase.js';
import { httpsLink } from '../lib/studio.js';
import DayPlanPanel from '../components/DayPlanPanel.jsx';
import BusinessContact from '../components/business/BusinessContact.jsx';
import CaptureDialog from '../components/CaptureDialog.jsx';
import { useCommandPalette } from '../components/CommandPalette.jsx';
import VideoEditor from '../components/VideoEditor.jsx';
import ActionCard from '../components/today/ActionCard.jsx';
import ApproveVideos from '../components/today/ApproveVideos.jsx';
import TaskEdit from '../components/today/TaskEdit.jsx';
import RuleEdit from '../components/today/RuleEdit.jsx';
import VideoFeedback from '../components/today/VideoFeedback.jsx';
import Inbox from './Inbox.jsx';

const PAGE = 7;
const EVENING = 17;
const must = (result, message = 'Could not save your change.') => { if (result?.error) throw new Error(message); return result; };

/** Today: what needs a decision, the day it has to fit into, and the messages coming in. */
export default function Today() {
  const { settings, updateUiPreferences } = useAuth();
  const { projects, todoBoards } = useWorkspace();
  const tasks = useCrud('tasks');
  const videos = useCrud('studio_videos');
  const documents = useRows('venture_documents');
  const pages = useRows('context_pages');
  const suggestions = useRows('context_suggestions');
  const planner = useTaskPlannerFor(tasks, todoBoards);
  const drag = useTaskDragSource();
  const business = useBusinessData();
  const palette = useCommandPalette();
  const toast = useToast();
  const navigate = useNavigate();
  const dayItems = useRef([]);
  const [focus, setFocus] = useState(false);
  const [index, setIndex] = useState(0);
  const [limit, setLimit] = useState(PAGE);
  const [picked, setPicked] = useState([]);
  const [editor, setEditor] = useState(null);
  const [pending, setPending] = useState(false);
  const [undo, setUndo] = useState([]);
  const [now, setNow] = useState(Date.now);
  useEffect(() => { const tick = setInterval(() => setNow(Date.now()), 30000); return () => clearInterval(tick); }, []);

  const prefs = settings?.ui_preferences || {};
  const hidden = prefs.todayActions || {};
  const day = dayKey(new Date(now));
  const cards = todayActions({ tasks: planner.openTasks, needs: needsAttention(business), deals: business.deals, videos: videos.rows, documents: documents.rows,
    suggestions: suggestions.rows, pages: pages.rows, contacts: business.contacts, allTasks: planner.tasks, projects: projects.rows, businesses: business.businesses, schedule: prefs.factorySchedule, setup: prefs.velvetSetup, day, hidden, now });
  const visible = cards.slice(0, limit);
  const cursor = Math.min(index, Math.max(0, visible.length - 1));
  const current = visible[cursor];
  const selected = cards.filter((c) => picked.includes(c.id));
  const loading = planner.loading || business.loading || videos.loading;

  async function run(fn) {
    if (pending) return;
    setPending(true);
    try { await fn(); } catch (e) { toast({ tone: 'error', message: e.message || 'Could not save your change.' }); }
    finally { setPending(false); }
  }
  const remember = (fn) => setUndo((list) => [...list, fn].slice(-20));
  const revert = () => { const last = undo.at(-1); if (last) run(async () => { await last(); setUndo((list) => list.slice(0, -1)); }); };
  const pick = (id) => setPicked((old) => (old.includes(id) ? old.filter((v) => v !== id) : [...old, id]));

  /* ---------- what the buttons do ---------- */
  const hide = (list, value) => list.length && run(async () => {
    const previous = Object.fromEntries(list.map((c) => [c.id, hidden[c.id] ?? null]));
    await updateUiPreferences('todayActions', Object.fromEntries(list.map((c) => [c.id, value])));
    remember(() => updateUiPreferences('todayActions', previous));
    setPicked([]);
  });
  const patchVideos = async (list, change) => {
    const done = [];
    try {
      for (const video of list) { must(await videos.patch(video.id, change(video)), 'Could not save the video.'); done.push(video); }
      setPicked([]);
    } finally {
      if (done.length) remember(async () => { for (const v of done) must(await videos.patch(v.id, { stage: v.stage, scheduled_at: v.scheduled_at || null, feedback: v.feedback || '' })); });
    }
  };
  const patchDeal = async (deal, change) => {
    await saveRow('business_deals', deal.id, change);
    notifyDataChanged('business_deals');
    return async () => { await saveRow('business_deals', deal.id, { next_step: deal.next_step, next_step_date: deal.next_step_date }); notifyDataChanged('business_deals'); };
  };
  const complete = (card) => run(async () => {
    must(await planner.toggleDone(card.task));
    remember(async () => must(await tasks.patch(card.task.id, { column_name: card.task.column_name })));
  });
  // Moves tasks and follow-ups to another day; a time block left on today goes with them.
  const move = (list, date) => run(async () => {
    const back = [];
    try {
      for (const card of list) {
        if (card.deal?.next_step_date) back.push(await patchDeal(card.deal, { next_step_date: date }));
        if (card.type !== 'task') continue;
        const { task } = card, block = planner.blocks[task.id];
        must(await tasks.patch(task.id, { due_date: date }));
        back.push(async () => must(await tasks.patch(task.id, { due_date: task.due_date || null })));
        if (!block || dayKey(new Date(block.start)) >= date) continue;
        await planner.unschedule(task.id);
        back.push(() => planner.schedule(task.id, block.start, block.mins));
      }
      setPicked([]);
    } finally { if (back.length) remember(async () => { for (const step of back) await step(); }); }
  });
  // Drop takes a missed task off the day. It keeps its place in To-do, without a date.
  const drop = (card) => run(async () => {
    must(await tasks.patch(card.task.id, { due_date: null, priority: ['High', 'Urgent'].includes(card.task.priority) ? 'Medium' : card.task.priority }));
    remember(async () => must(await tasks.patch(card.task.id, { due_date: card.task.due_date, priority: card.task.priority })));
  });
  // A suggested rule only counts once it is saved here. Undo puts the page and the suggestion back.
  const settleRule = async (card, text) => {
    const { project_id, field } = card.suggestion;
    const write = async (from, to) => must(await saveContextPage('venture', project_id, { [field]: { from, to } }), 'Could not save the rule. The page may have changed, so check it and try again.');
    if (text != null) await write(card.current, text);
    const { user_id: _owner, ...row } = card.suggestion;
    const gone = await remove('context_suggestions', card.suggestion.id);
    remember(async () => {
      if (text != null) await write(text, card.current);
      if (!gone?.error) must(await insert('context_suggestions', [row]));
      ['context_pages', 'context_suggestions'].forEach(notifyDataChanged);
    });
    ['context_pages', 'context_suggestions'].forEach(notifyDataChanged);
    must(gone, 'Saved, but the card could not be cleared. Ignore it to remove it.');
    if (text != null) toast(`Saved to ${card.venture}`);
  };
  const contactOf = (card) => business.contacts.find((c) => c.id === card.contactId);
  const businessOf = (card) => business.businesses.find((b) => b.id === card.businessId);
  const openContact = (card) => {
    const contact = contactOf(card), owner = businessOf(card);
    if (contact && owner) setEditor({ ...card, contact, business: owner });
    else if (owner) navigate(workspacePath({ id: owner.project_id, kind: 'business' }, card.reviewId ? 'reviews' : 'crm'));
  };
  const makeTask = (card) => run(async () => {
    const owner = businessOf(card);
    await addBusinessTask(owner, projects.rows.find((p) => p.id === owner.project_id), { title: 'Reply to ' + card.title, dueDate: day });
    await updateUiPreferences('todayActions', { [card.id]: 'dismissed' });
    toast('Task added');
  });
  const edit = (card) => (card.type === 'task' || card.type === 'video' || card.type === 'rule' ? setEditor(card) : card.type === 'business' || card.type === 'review' ? openContact(card) : actionsFor(card)[0].run());

  // The first action is what Enter does.
  function actionsFor(card) {
    if (card.type === 'task') return card.late
      ? [{ label: 'Complete', run: () => complete(card) }, { label: 'Move to today', run: () => move([card], day) }, { label: 'Tomorrow', run: () => move([card], addDays(day, 1)) }, { label: 'Drop', title: 'Take it off the day. It stays in To-do without a date.', run: () => drop(card) }]
      : [{ label: 'Complete', run: () => complete(card) }, { label: 'Tomorrow', run: () => move([card], addDays(day, 1)) }, { label: 'Edit', run: () => edit(card) }];
    if (card.type === 'video') {
      const preview = httpsLink(card.video.preview_url);
      return card.kind === 'late'
        ? [{ label: 'Mark posted', title: 'Add the post link', run: () => setEditor({ ...card, video: { ...card.video, stage: 'Posted' } }) }, { label: 'Reschedule', run: () => setEditor({ type: 'approve', videos: [card.video], reschedule: true }) }]
        : [{ label: 'Approve', run: () => setEditor({ type: 'approve', videos: [card.video] }) }, ...(card.video.rendered_preview ? [{ label: 'Watch', run: () => edit(card) }] : preview ? [{ label: 'Watch', href: preview }] : []),
          { label: 'Request changes', run: () => setEditor({ type: 'feedback', video: card.video }) }, { label: 'Reject', title: 'Moves it back to Ideas', run: () => run(() => patchVideos([card.video], () => ({ stage: 'Idea', scheduled_at: null }))) }];
    }
    if (card.type === 'rule') return [{ label: 'Save', run: () => run(() => settleRule(card, card.next)) }, { label: 'Edit', run: () => edit(card) }, { label: 'Ignore', run: () => run(() => settleRule(card, null)) }];
    if (card.type === 'setup') return [{ label: 'Connect', run: () => run(async () => { await updateUiPreferences('velvetSetup', { step: card.step }); navigate('/welcome'); }) }];
    if (card.type === 'starter') return [{ label: card.label, run: () => (card.start === 'task' ? palette.open() : card.start === 'profile' ? navigate(workspacePath(projects.rows.find((p) => p.id === card.projectId), 'context')) : setEditor({ capture: card.start })) }];
    if (card.type === 'studio') return [{ label: 'Open Studio', run: () => navigate('/studio?venture=' + card.projectId) }];
    if (card.type === 'review') return [{ label: 'Reply', run: () => openContact(card) }, { label: 'Make a task', run: () => makeTask(card) }];
    const phone = contactOf(card)?.phone;
    return [{ label: card.kind === 'lead' ? 'Reply' : 'Open', run: () => openContact(card) }, ...(phone ? [{ label: 'Call', href: 'tel:' + phone.replace(/[^+\d]/g, '') }] : []),
      ...(card.kind === 'followup' ? [{ label: 'Done', title: 'Clear this step and plan the next one', run: () => run(async () => remember(await patchDeal(card.deal, { next_step: null, next_step_date: null }))) }, { label: 'Tomorrow', run: () => move([card], addDays(day, 1)) }] : [])];
  }

  /* ---------- the morning plan and the evening check ---------- */
  const evening = new Date(now).getHours() >= EVENING;
  const proposal = morningPlan(cards, planner.planned);
  const unfinished = cards.filter((c) => c.type === 'task' && c.task.due_date);
  const planDay = () => run(async () => {
    const taken = [...dayItems.current], placed = [];
    for (const task of proposal) {
      const start = findFreeSlot({ items: taken, from: new Date(), mins: DEFAULT_MINS, days: 1, lo: 8 * 60, hi: 21 * 60, skipTaskId: task.id });
      if (!start) break;
      const ends = new Date(+start + DEFAULT_MINS * 60000);
      taken.push({ id: 'plan:' + task.id, title: task.title, starts_at: start.toISOString(), ends_at: ends.toISOString() });
      await planner.schedule(task.id, start, DEFAULT_MINS);
      placed.push(task.id);
    }
    if (!placed.length) throw new Error('There is no free time left today.');
    remember(async () => { for (const id of placed) await planner.unschedule(id); });
    toast(placed.length === 1 ? 'Planned 1 priority' : `Planned ${placed.length} priorities`);
  });

  /* ---------- batches ---------- */
  const pickedVideos = selected.filter((c) => c.kind === 'approve').map((c) => c.video);
  const movable = selected.filter((c) => c.type === 'task' || c.kind === 'followup');
  const waitingVideos = cards.filter((c) => c.kind === 'approve');

  useEffect(() => {
    const onKey = (e) => {
      if (e.defaultPrevented || pending || e.metaKey || e.altKey || e.ctrlKey || e.repeat || editor ||
        e.target.closest?.('input:not([type=checkbox]),textarea,select,[contenteditable="true"],[role="dialog"]') || document.querySelector('[aria-modal="true"]')) return;
      const k = e.key.toLowerCase();
      if (k === 'p' || (k === 'escape' && focus)) setFocus((v) => !v);
      else if (k === 'j') { if (cursor + 1 >= visible.length && limit < cards.length) setLimit(limit + PAGE); setIndex(Math.min(cursor + 1, Math.max(0, cards.length - 1))); }
      else if (k === 'k') setIndex(Math.max(0, cursor - 1));
      else if (k === 'z' && undo.length) revert();
      else if (k === 'enter' && current && !e.target.closest?.('a,button')) actionsFor(current)[0].run();
      else if (k === 's' && current) hide(selected.length ? selected : [current], tomorrowMorning());
      else if (k === 'x' && current) pick(current.id);
      else if (k === 'e' && current) edit(current);
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const cardProps = (card) => ({
    card, pending, actions: actionsFor(card), picked: picked.includes(card.id), onPick: () => pick(card.id),
    onSnooze: () => hide([card], tomorrowMorning()), onDismiss: () => hide([card], 'dismissed'),
  });
  const failed = planner.error || business.error || videos.error || documents.error || suggestions.error;

  return <section className="vx-page vx-today">
    <header className="vx-bar"><h1>Today</h1>
      {!evening && proposal.length > 0 && <button className="btn" disabled={pending || loading} onClick={planDay} title="Fits your three most urgent tasks around today’s events"><i className="ti ti-calendar-plus" aria-hidden="true" />Plan my day</button>}
      {evening && unfinished.length > 0 && <button className="btn" disabled={pending || loading} onClick={() => move(unfinished, addDays(day, 1))}><i className="ti ti-calendar-share" aria-hidden="true" />Move {unfinished.length} unfinished to tomorrow</button>}
      <Link className="btn" to="/calendar?view=tasks">All tasks</Link>
    </header>
    <div className="vx-today-grid">
      <section className={'vx-sheet vx-actions' + (focus ? ' vx-focus' : '')} aria-label="Actions">
        <div className="vx-bar"><h2>{focus ? `${cards.length ? cursor + 1 : 0} of ${cards.length}` : `Actions · ${cards.length}`}</h2>
          {undo.length > 0 && <button className="btn btn--sm" disabled={pending} onClick={revert} title="Undo (Z)"><i className="ti ti-arrow-back-up" aria-hidden="true" />Undo</button>}
          <button className="btn btn--sm" aria-pressed={focus} title="One card at a time (P)" onClick={() => setFocus(!focus)}><i className={'ti ' + (focus ? 'ti-minimize' : 'ti-maximize')} aria-hidden="true" />{focus ? 'Exit' : 'Plow mode'}</button>
        </div>
        {!focus && selected.length > 0 && <div className="vx-bar vx-batch" role="group" aria-label="Selected cards"><span>{selected.length} selected</span>
          {pickedVideos.length > 0 && pickedVideos.length < waitingVideos.length && <button className="btn btn--sm" onClick={() => setPicked(waitingVideos.map((c) => c.id))}>Select all {waitingVideos.length} videos</button>}
          {pickedVideos.length > 0 && <button className="btn btn--sm" disabled={pending} onClick={() => setEditor({ type: 'approve', videos: pickedVideos })}>Approve {pickedVideos.length}</button>}
          {movable.length > 0 && <button className="btn btn--sm" disabled={pending} onClick={() => move(movable, addDays(day, 1))}>Move {movable.length} to tomorrow</button>}
          <button className="btn btn--sm" disabled={pending} onClick={() => hide(selected, tomorrowMorning())}>Snooze</button>
          <button className="btn btn--sm" disabled={pending} onClick={() => hide(selected, 'dismissed')}>Dismiss</button>
          <button className="btn btn--ghost btn--sm" onClick={() => setPicked([])}>Clear</button></div>}
        {failed && <p role="alert">Some actions could not load. <button className="btn btn--sm" onClick={() => { planner.reload(); planner.reloadBoards(); business.reload(); videos.reload(); documents.reload(); }}>Retry</button></p>}
        {!current && (loading ? <p role="status">Loading actions…</p> : !failed && <div className="vx-clear"><i className="ti ti-circle-check" aria-hidden="true" /><strong>Nothing needs you right now</strong><p>Late tasks, follow-ups, new leads and videos to approve show up here.</p></div>)}
        {focus ? current && <ActionCard key={current.id} large {...cardProps(current)} />
          : visible.map((card, i) => <ActionCard key={card.id} {...cardProps(card)} current={i === cursor} onFocus={() => setIndex(i)}
            dragProps={card.type === 'task' ? drag.dragProps(card.task) : undefined} dragClass={card.type === 'task' ? drag.rowClass(card.task) : ''} />)}
        {focus && current && <div className="vx-bar vx-focus-nav"><button className="btn" disabled={!cursor} onClick={() => setIndex(cursor - 1)}>Previous</button><button className="btn" disabled={cursor + 1 >= cards.length} onClick={() => { setLimit(Math.max(limit, cursor + 2)); setIndex(cursor + 1); }}>Next</button>
          <span className="vx-keys"><kbd className="cmdk-kbd">Enter</kbd> do it <kbd className="cmdk-kbd">S</kbd> snooze <kbd className="cmdk-kbd">J</kbd> next <kbd className="cmdk-kbd">Esc</kbd> exit</span></div>}
        {!focus && cards.length > limit && <button className="btn btn--ghost" onClick={() => setLimit(limit + PAGE)}>{cards.length - limit} more</button>}
      </section>
      <section className="vx-sheet vx-day" aria-label="Day plan"><DayPlanPanel planner={planner} itemsRef={dayItems} cfg={prefs.todayPlan} onCfg={(cfg) => run(() => updateUiPreferences('todayPlan', cfg))} /></section>
      <div className="vx-inbox"><Inbox /></div>
    </div>

    {editor?.type === 'task' && <TaskEdit task={editor.task} onClose={() => setEditor(null)} onSave={async (fields) => !(await tasks.patch(editor.task.id, fields)).error} />}
    {editor?.type === 'video' && <VideoEditor video={editor.video} onClose={() => setEditor(null)} onSave={async (fields) => { must(await videos.patch(editor.video.id, fields), 'Could not save the video.'); }} />}
    {editor?.type === 'approve' && <ApproveVideos videos={editor.videos} reschedule={editor.reschedule} onClose={() => setEditor(null)} onSave={(times) => patchVideos(editor.videos, (v) => ({ stage: 'Scheduled', scheduled_at: times[v.id] }))} />}
    {editor?.type === 'rule' && <RuleEdit card={editor} onClose={() => setEditor(null)} onSave={(text) => settleRule(editor, text)} />}
    {editor?.capture && <CaptureDialog kind={editor.capture} onClose={() => setEditor(null)} />}
    {editor?.type === 'feedback' && <VideoFeedback video={editor.video} onClose={() => setEditor(null)} onSave={(feedback) => patchVideos([editor.video], () => ({ stage: 'Making', feedback }))} />}
    {editor?.contact && <BusinessContact initialDealId={editor.dealId} contact={business.contacts.find((c) => c.id === editor.contact.id) || editor.contact} business={editor.business} project={projects.rows.find((p) => p.id === editor.business.project_id)} data={business} onClose={() => setEditor(null)} onOpenContact={(id) => setEditor({ ...editor, contact: business.contacts.find((c) => c.id === id) })} />}
  </section>;
}
