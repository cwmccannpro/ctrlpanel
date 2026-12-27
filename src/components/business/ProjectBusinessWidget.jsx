import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { BUSINESS_OUTBOUND_ENABLED, hasOutboundSteps, businessStats, isOpenStage, money, needsAttention, stagesOf } from '../../lib/business.js';
import { workspacePath } from '../../lib/projectRoutes.js';
import { timeAgo } from '../../lib/helpers.js';
import { useBusinessScope } from './BusinessScope.jsx';
import BusinessNumbers from './BusinessNumbers.jsx';
import BusinessNeeds from './BusinessNeeds.jsx';
import '../../styles/business.css';

const stars = (n) => '★'.repeat(n) + '☆'.repeat(5 - n);

/**
 * A business widget on the project dashboard: `widget` is numbers, needs, pipeline, leads,
 * reviews or automations. Reads the page's shared business data, so several widgets cost one load.
 */
export default function ProjectBusinessWidget({ project, widget }) {
  const scope = useBusinessScope();
  const data = scope?.data;
  const business = data?.business;
  const stats = useMemo(() => (business ? businessStats(data, { businessId: business.id }) : null), [data, business]);
  const needs = useMemo(() => (data ? needsAttention(data) : []), [data]);
  const go = (section) => workspacePath(project, section);

  if (!data || (data.loading && !business)) return <p className="project-widget-empty">Loading…</p>;
  if (!business) return <Link className="project-widget-link" to={go('business')}>Turn on business tools<i className="ti ti-arrow-right" /></Link>;

  switch (widget) {
    case 'numbers': return <BusinessNumbers stats={stats} compact />;
    case 'needs': return <BusinessNeeds items={needs.slice(0, 6)} onOpenContact={scope.openContact} onReviews={undefined} />;
    case 'pipeline': {
      const open = data.deals.filter((d) => isOpenStage(d.stage));
      const stages = stagesOf(business).filter(isOpenStage);
      const top = Math.max(1, ...stages.map((s) => open.filter((d) => d.stage === s).length));
      return <>
        <ul className="pw-stages">
          {stages.map((stage) => {
            const deals = open.filter((d) => d.stage === stage);
            return <li key={stage}>
              <span className="pw-stage-name">{stage}</span>
              <span className="pw-stage-bar" aria-hidden="true"><span style={{ width: `${(deals.length / top) * 100}%` }} /></span>
              <span className="pw-stage-count">{deals.length}</span>
              <span className="pw-stage-value">{money(deals.reduce((sum, d) => sum + Number(d.value || 0), 0))}</span>
            </li>;
          })}
        </ul>
        <Link className="project-widget-link" to={go('crm')}>Open pipeline<i className="ti ti-arrow-right" /></Link>
      </>;
    }
    case 'leads': {
      const newest = data.contacts.slice().sort((a, b) => String(b.created_at).localeCompare(String(a.created_at))).slice(0, 6);
      if (!newest.length) return <p className="project-widget-empty">No contacts yet. Share the lead form from Business setup.</p>;
      return <ul className="project-widget-list">
        {newest.map((c) => <li key={c.id} className="project-task-row">
          <button type="button" className="pw-link" onClick={() => scope.openContact(c.id)}>{c.name || c.email || c.phone || 'New contact'}</button>
          <span className="list-row-meta">{c.source || ''} {timeAgo(c.created_at)}</span>
        </li>)}
      </ul>;
    }
    case 'reviews': {
      const waiting = data.reviews.filter((r) => r.reply_status !== 'posted').length;
      return <>
        <p className="pw-headline"><strong>{stats.rating ? `${stats.rating}★` : '—'}</strong> {stats.reviews} reviews{waiting ? ` · ${waiting} to answer` : ''}</p>
        <ul className="project-widget-list">
          {data.reviews.slice(0, 4).map((r) => <li key={r.id} className="pw-review">
            <span className="biz-stars" aria-label={`${r.rating} stars`}>{stars(r.rating || 0)}</span>
            <span className="pw-review-body">{r.author}: {r.body || 'No text'}</span>
          </li>)}
        </ul>
        <Link className="project-widget-link" to={go('reviews')}>Open reviews<i className="ti ti-arrow-right" /></Link>
      </>;
    }
    case 'automations': {
      const failed = data.messages.filter((m) => m.status === 'failed' || m.status === 'skipped');
      return <>
        <ul className="project-widget-list">
          {data.automations.map((a) => <li key={a.id} className={`project-task-row${a.enabled ? '' : ' is-off'}`}>
            <span>{a.name}</span><span className="list-row-meta">{!BUSINESS_OUTBOUND_ENABLED && hasOutboundSteps(a) ? 'Paused' : a.enabled ? `${a.runs || 0}×` : 'off'}</span>
          </li>)}
        </ul>
        {failed.length > 0 && <p className="project-error">{failed.length} message{failed.length === 1 ? '' : 's'} not sent. {failed[0].error || ''}</p>}
        <Link className="project-widget-link" to={go('automations')}>Open automations<i className="ti ti-arrow-right" /></Link>
      </>;
    }
    default: return null;
  }
}
