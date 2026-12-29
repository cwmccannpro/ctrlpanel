import useSectionSettings from '../lib/useSectionSettings.js';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import CaptureDialog from '../components/CaptureDialog.jsx';
import { useToast } from '../components/Toaster.jsx';
import { useWorkspace } from '../components/WorkspaceProvider.jsx';
import { primaryBoard } from '../lib/boards.js';
import { taskRowFromCapture } from '../lib/commandPalette.js';
import { dayKey } from '../lib/helpers.js';
import { insert } from '../lib/supabase.js';
import { senderParts } from '../lib/senderParts.js';
import { notifyDataChanged } from '../lib/useData.js';
import InboxConnections from '../components/InboxConnections.jsx';
import { inboxApi, filterInbox, messageKey } from '../lib/inbox.js';
import '../styles/inbox.css';

const providerName = { gmail: 'Gmail', outlook: 'Outlook', instagram: 'Instagram', facebook: 'Facebook Messenger', twilio: 'Twilio' };
const dateLabel = date => {
  const d = new Date(date);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
};

/** Turn a message into a to-do for today, or into a lead on one of your businesses. */
function MessageActions({ message }) {
  const { projects, todoBoards } = useWorkspace();
  const toast = useToast();
  const [lead, setLead] = useState(false);
  const [state, setState] = useState('');
  const person = senderParts(message.sender);
  async function addTask() {
    setState('saving');
    const title = `Reply to ${person.name}: ${message.subject}`.slice(0, 200);
    const row = { ...taskRowFromCapture({ title }, primaryBoard(todoBoards.rows, { projects: projects.rows }), dayKey(new Date())), description: message.url || null };
    const { data, error } = await insert('tasks', [row]).catch((reason) => ({ error: reason }));
    if (error || !data?.length) { setState(''); toast({ tone: 'error', message: 'Could not add the task. Try again.' }); return; }
    setState('saved'); notifyDataChanged('tasks'); toast('Added to today’s tasks');
  }
  return <>
    <button className="btn" disabled={!!state} onClick={addTask}><i className="ti ti-checkbox" aria-hidden="true" />{state === 'saved' ? 'Task added' : 'Task'}</button>
    <button className="btn" onClick={() => setLead(true)}><i className="ti ti-user-plus" aria-hidden="true" />Lead</button>
    {lead && <CaptureDialog kind="lead" initial={person} onClose={() => setLead(false)} />}
  </>;
}

function MessageReader({ message, onBack, onReconnect }) {
  const [detail, setDetail] = useState(null);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setDetail(null); setError('');
    inboxApi.detail(message.account_id, message.id, controller.signal).then(result => {
      if (!controller.signal.aborted) setDetail(result);
    }).catch(e => { if (!controller.signal.aborted) setError({ message: e.message, code: e.code }); });
    return () => controller.abort();
  }, [message.account_id, message.id, retry]);
  return <article className="inbox-reader">
    <div className="inbox-reader-bar"><button className="btn inbox-back" onClick={onBack}><i className="ti ti-arrow-left" /> Back to messages</button>
      <MessageActions message={message} />
      {message.url && <a className="btn" href={message.url} target="_blank" rel="noreferrer">Open in {providerName[message.provider]} <i className="ti ti-external-link" /></a>}
    </div>
    <div className="inbox-reader-head"><span className="inbox-muted">{message.channel || providerName[message.provider]} · {message.address}</span>
      <h2>{message.subject}</h2><strong>{message.sender}</strong><time dateTime={message.date}>{new Date(message.date).toLocaleString()}</time>
    </div>
    {error ? <div className="inbox-notice" role="alert">{error.code === 'reconnect_required' ? 'Sign in again to restore this connection.' : 'This message could not load. Please try again.'}<button className="btn" onClick={() => error.code === 'reconnect_required' ? onReconnect(message.provider, message.account_id) : setRetry(n => n + 1)}>{error.code === 'reconnect_required' ? 'Reconnect' : 'Retry'}</button></div>
      : detail ? <div className="inbox-message-body">{detail.body}</div> : <p className="inbox-reader-loading" role="status">Loading message…</p>}
    <p className="inbox-reader-footer">Reading here leaves the provider’s read status unchanged. Reply, view attachments, or manage the conversation in the original app. SMS and Instagram may not provide an unread status.</p>
  </article>;
}

export default function Inbox() {
  const [status, setStatus] = useState(null);
  const [messages, setMessages] = useState([]);
  const [errors, setErrors] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [updated, setUpdated] = useState(null);
  const [connections, setConnections] = useState(false);
  useSectionSettings('inbox', setConnections);
  const navigate = useNavigate();
  const [connecting, setConnecting] = useState('');
  const [connectionError, setConnectionError] = useState('');
  const connectingRef = useRef(false);
  const [account, setAccount] = useState('all');
  const [unread, setUnread] = useState(false);
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState(null);
  const [params, setParams] = useSearchParams();
  const [callbackNotice] = useState(() => params.get('error') || (params.get('connected') ? `${params.get('connected')} connected.` : ''));
  const generation = useRef(0);
  const connect = async (provider, accountId) => {
    if (connectingRef.current) return;
    if (provider === 'twilio') return navigate('/settings#inbox', { state: { reconnectPhone: accountId } });
    connectingRef.current = true;
    setConnecting(accountId || provider); setConnectionError('');
    try {
      const result = await inboxApi.connect(provider, accountId);
      window.location.assign(result.url);
    } catch (e) {
      setConnectionError(e.status === 401 ? 'Please sign in to Velvet Ox again to connect your accounts.' : 'We could not start sign-in. Please try again shortly.');
    } finally { connectingRef.current = false; setConnecting(''); }
  };
  useEffect(() => {
    if (params.has('connected') || params.has('error')) {
      const next = new URLSearchParams(params); next.delete('connected'); next.delete('error'); setParams(next, { replace: true });
    }
  }, [params, setParams]);
  const refresh = useCallback(async () => {
    const run = ++generation.current;
    setLoading(true); setError('');
    try {
      const next = await inboxApi.status();
      if (run !== generation.current) return;
      setStatus(next);
      setAccount(current => current === 'all' || next.accounts.some(a => a.id === current) ? current : 'all');
      // Each account gets a bounded request; failures leave the other feeds available.
      const results = [];
      for (let i = 0; i < next.accounts.length; i += 3) {
        results.push(...await Promise.allSettled(next.accounts.slice(i, i + 3).map(a => inboxApi.messages(a.id))));
        if (run !== generation.current) return;
      }
      const failed = new Set(), fresh = [], problems = [];
      results.forEach((result, index) => {
        const id = next.accounts[index].id;
        if (result.status === 'rejected') { failed.add(id); problems.push({ account: id, code: result.reason.code || 'provider_unavailable', message: 'This account could not refresh. Please try again shortly.' }); }
        else { fresh.push(...result.value.messages); problems.push(...result.value.errors); if (result.value.errors.length) failed.add(id); }
      });
      setMessages(previous => [...fresh, ...previous.filter(m => failed.has(m.account_id))]);
      setErrors(problems); setUpdated(new Date());
    } catch (e) { if (run === generation.current) { setError(e.status === 401 ? 'Please sign in to Velvet Ox again to load your Inbox.' : 'Your Inbox could not load. Please try again shortly.'); if (e.setup) setStatus(previous => previous || e.setup); } }
    finally { if (run === generation.current) setLoading(false); }
  }, []);
  useEffect(() => { refresh(); return () => { generation.current++; }; }, [refresh]);
  const visible = filterInbox(messages, { account, unread, search });
  const active = visible.find(m => messageKey(m) === selected);
  const accounts = status?.accounts || [];
  // Nothing connected (or nothing known yet): one message fills the page, with no empty reader beside it.
  const blank = !accounts.length && !messages.length;
  return <div className="inbox-page">
    <h1 className="sr-only">Inbox</h1>
    {callbackNotice && <p className="inbox-notice" role="status">{callbackNotice}</p>}
    {connectionError && !connections && <p className="inbox-notice" role="alert">{connectionError}</p>}
    {error && <div className="inbox-notice" role="alert"><span>{error}</span><button className="btn" disabled={loading} onClick={refresh}>Retry</button></div>}
    {errors.map(problem => {
      const affected = accounts.find(a => a.id === problem.account);
      const reconnect = problem.code === 'reconnect_required';
      return <div className="inbox-notice" role="alert" key={problem.account}><span><strong>{affected?.address}</strong> · {reconnect ? 'Sign in again to keep receiving messages.' : 'Messages could not refresh. Please try again shortly.'} Previously loaded messages may be out of date.</span>
        <button className="btn" disabled={loading || !!connecting} onClick={() => reconnect && affected ? connect(affected.provider, affected.id) : refresh()}>{connecting === problem.account ? 'Connecting…' : reconnect ? 'Reconnect' : 'Retry'}</button></div>;
    })}
    <div className="inbox-workspace">
      <div className="inbox-toolbar"><div className="segmented" role="group" aria-label="Message filter">
        <button type="button" className={unread ? '' : 'active'} aria-pressed={!unread} onClick={() => setUnread(false)}>All messages</button><button type="button" className={unread ? 'active' : ''} aria-pressed={unread} onClick={() => setUnread(true)}>Unread</button></div>
        <label className="inbox-search"><i className="ti ti-search" aria-hidden="true" /><input className="input" type="search" aria-label="Search loaded messages" placeholder="Search loaded messages" value={search} onChange={e => setSearch(e.target.value)} /></label>
        <label className="inbox-account-select"><span className="sr-only">Filter by account</span><select className="select" value={account} onChange={e => setAccount(e.target.value)}><option value="all">All accounts</option>{accounts.map(a => <option key={a.id} value={a.id}>{a.address}</option>)}</select></label>
        <div className="inbox-actions"><button className="btn" disabled={loading} onClick={refresh}><i className="ti ti-refresh" /> {loading ? 'Refreshing…' : 'Refresh'}</button>
          </div>
      </div>
      <div className={`inbox-columns${active ? ' has-selection' : ''}${blank ? ' is-blank' : ''}`}>
        <section className="inbox-list" aria-label="Messages" aria-busy={loading}>
          {!blank && <div className="inbox-list-caption"><span>{visible.length} loaded {visible.length === 1 ? 'message' : 'messages'}</span>{updated && <span>Checked {updated.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</span>}</div>}
          {loading && !messages.length ? <div className="inbox-empty" role="status"><i className="ti ti-inbox" /><p>Loading your inbox…</p></div>
            : error && !accounts.length ? <div className="inbox-empty"><i className="ti ti-cloud-off" aria-hidden="true" /><h2>Messages did not load</h2><p>Your connected accounts have not changed.</p></div>
            : !accounts.length ? <div className="inbox-empty"><i className="ti ti-inbox" aria-hidden="true" /><h2>No accounts connected</h2><p>Connect email, Instagram, a Facebook Page or an SMS number to read its messages here.</p><button className="btn btn--accent" onClick={() => setConnections(true)}>Connect an account</button></div>
              : !visible.length ? <div className="inbox-empty"><i className="ti ti-mail-opened" /><h2>{search || unread || account !== 'all' ? 'No matching messages' : errors.length ? 'Messages unavailable' : 'No recent messages'}</h2><p>{errors.length ? 'Check the connection errors above and retry.' : 'Refresh to check for new mail or change your filters.'}</p>{(search || unread || account !== 'all') && <button className="btn" onClick={() => { setSearch(''); setUnread(false); setAccount('all'); }}>Clear filters</button>}</div>
                : visible.map(message => <button key={messageKey(message)} className={`inbox-row${message.unread ? ' is-unread' : ''}${messageKey(message) === selected ? ' is-selected' : ''}`} aria-pressed={messageKey(message) === selected} onClick={() => setSelected(messageKey(message))}>
                  <span className="inbox-avatar" aria-hidden="true">{message.sender.trim().slice(0, 1).toUpperCase()}</span>
                  <span className="inbox-row-main"><span className="inbox-row-top"><strong>{message.sender}</strong><time dateTime={message.date}>{dateLabel(message.date)}</time></span>
                    <span className="inbox-row-subject">{message.unread && <span className="inbox-unread-dot" aria-label="Unread" />}{message.subject}</span>
                    <span className="inbox-row-preview">{message.preview}</span><span className="inbox-row-source">{message.channel || providerName[message.provider]} · {message.address}</span></span>
                </button>)}
          {accounts.length > 0 && <p className="inbox-feed-note">Latest 20 emails, texts or conversations per account. Search covers loaded messages. Unread includes only accounts that report read status. Refresh checks every connected account.</p>}
        </section>
        {active ? <MessageReader key={messageKey(active)} message={active} onBack={() => setSelected(null)} onReconnect={connect} /> : !blank && <div className="inbox-reader inbox-reader-empty"><i className="ti ti-mail-opened" aria-hidden="true" /><h2>No message selected</h2><p>Select a message to read it here.</p><span className="inbox-muted">Replies and attachments open in the original app.</span></div>}
      </div>
    </div>
    {connections && <InboxConnections status={status} problems={errors} checking={loading} checked={!!updated && !error} connecting={connecting} error={connectionError} onConnect={connect} onClose={() => setConnections(false)} onChanged={refresh} />}
  </div>;
}
