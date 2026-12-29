import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useWorkspace } from '../WorkspaceProvider.jsx';
import { useToast } from '../Toaster.jsx';
import { todoColumnPath } from '../../lib/links.js';
import { contextText } from '../../lib/ventureContext.js';
import { useRows } from '../../lib/useData.js';
import { channelAccountIds } from '../../lib/channelAccounts.js';
import { socialSections } from '../../lib/socialPlatforms.js';
import { CHANNEL_ENGINES, CHANNEL_PLATFORMS, channelDefaults, contentFactoryPrompt } from '../../lib/projectKinds.js';
import '../../styles/business.css';

/**
 * The Channel tab of a channel project: what Content Factory needs to make it, a prompt that
 * sets it up there, and the connected Socials accounts whose numbers belong to it.
 * Content Factory runs on the desktop (no API), so setup is the prompt plus the task list.
 */
export default function ChannelTab({ project, patch, compact = false }) {
  const { socials, projects } = useWorkspace();
  const toast = useToast();
  const channel = useMemo(() => ({ ...channelDefaults({ name: project.name, ...project.channel }), accounts: project.channel?.accounts || {} }), [project]);
  const [showPrompt, setShowPrompt] = useState(!compact && !project.channel?.setupCopied);
  const sections = socialSections(socials);
  const pages = useRows('context_pages');
  const context = contextText({ pages: pages.rows, project });
  const prompt = contentFactoryPrompt(project.name, channel) + (context ? `\n\nUse this for CHANNEL.md and STYLE.md:\n\n${context}` : '');

  const save = (fields) => patch({ channel: { ...project.channel, ...fields } })
    .catch(() => toast({ tone: 'error', message: 'Could not save the channel.' }));
  async function copy() {
    try {
      await navigator.clipboard.writeText(prompt);
      toast('Copied. Paste it into Claude in your Content Factory folder.');
      if (!project.channel?.setupCopied) save({ setupCopied: true });
    } catch {
      toast({ tone: 'error', message: 'Could not copy. Select the text and copy it instead.' });
    }
  }

  return (
    <div className={`channel-tab${compact ? ' channel-tab--compact' : ' fade-in'}`}>
      <div className="biz-numbers channel-facts">
        <div className="biz-number" title="Content Factory folder"><i className="ti ti-folder" aria-hidden="true" /><strong>{channel.slug}</strong></div>
        <div className="biz-number" title="Engine"><i className="ti ti-movie" aria-hidden="true" /><strong>{CHANNEL_ENGINES[channel.engine].label}</strong></div>
        <div className="biz-number" title="Posts a day"><i className="ti ti-calendar-repeat" aria-hidden="true" /><strong>{channel.perDay}/day</strong></div>
        <label className="biz-number" title="Make and post every day once set up">
          <button type="button" role="switch" aria-checked={channel.autopilot} aria-label="Autopilot" className={`switch ${channel.autopilot ? 'on' : ''}`}
            onClick={() => save({ autopilot: !channel.autopilot })} /><strong>Autopilot</strong>
        </label>
      </div>

      <section className="channel-accounts" aria-label="Accounts">
        {channel.platforms.map((id) => {
          const platform = CHANNEL_PLATFORMS.find((p) => p.id === id);
          const ids = channelAccountIds(project,id);
          const options = sections.filter(s => s.platform === id && !projects.rows.some(p=>p.id !== project.id && channelAccountIds(p,id).includes(s.id)));
          const linked = options.filter(s=>ids.includes(s.id));
          return (
            <div key={id} className="channel-account">
              <i className={`ti ${platform.icon}`} aria-hidden="true" />
              <span className="biz-muted">{platform.label}</span>{linked.map(a=><Link key={a.key} to={a.to}>{a.label}</Link>)}
              {options.length > 0 ? (
                <div>{options.map(a=><label className="vx-row" key={a.key}><input type="checkbox" checked={ids.includes(a.id)} onChange={e=>save({accounts:{...channel.accounts,[id]:e.target.checked ? [...ids,a.id] : ids.filter(v=>v!==a.id)}})} />{a.label}</label>)}</div>
              ) : <Link className="biz-muted" to="/socials">Connect</Link>}
            </div>
          );
        })}
      </section>

      <section className="channel-setup" aria-label="Set up in Content Factory">
        <div className="channel-setup-head">
          <button type="button" className="btn btn--accent" onClick={copy}><i className="ti ti-copy" aria-hidden="true" /> Copy setup prompt</button>
          {!compact && <button type="button" className="btn btn--ghost" aria-expanded={showPrompt} onClick={() => setShowPrompt(!showPrompt)}>
            <i className={`ti ${showPrompt ? 'ti-chevron-up' : 'ti-chevron-down'}`} aria-hidden="true" /> {showPrompt ? 'Hide' : 'Show'}
          </button>}
          {project.todo_board_id && project.todo_column_name && (
            <Link className="btn btn--ghost" to={todoColumnPath(project.todo_board_id, project.todo_column_name)}><i className="ti ti-columns-3" aria-hidden="true" /> Tasks</Link>
          )}
        </div>
        {showPrompt && <pre className="channel-prompt">{prompt}</pre>}
      </section>
    </div>
  );
}
