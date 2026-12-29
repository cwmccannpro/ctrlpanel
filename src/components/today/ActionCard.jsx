/** One thing to decide: what happened, why it matters, and the buttons that settle it. */
export default function ActionCard({ card, actions, current, picked, pending, large, onPick, onFocus, onSnooze, onDismiss, dragProps = {}, dragClass = '' }) {
  return <article className={`vx-card ${dragClass}${current ? ' is-current' : ''}${picked ? ' is-picked' : ''}${large ? ' is-large' : ''}`} aria-current={current || undefined} onFocus={onFocus} {...dragProps}>
    {!large && <input type="checkbox" aria-label={'Select ' + card.title} checked={picked} onChange={onPick} />}
    <i className={`ti ${card.icon || 'ti-bolt'} vx-card-icon${card.late ? ' is-late' : ''}`} aria-hidden="true" />
    <div className="vx-card-text"><strong>{card.title}</strong><p>{card.detail}</p></div>
    <div className="vx-card-actions">
      {actions.map((action, i) => action.href
        ? <a key={action.label} className="btn btn--sm" href={action.href} title={action.title}>{action.label}</a>
        : <button key={action.label} className={'btn btn--sm' + (large && !i ? ' btn--accent' : '')} disabled={pending} title={action.title} onClick={action.run}>{action.label}</button>)}
    </div>
    <div className="vx-card-later">
      <button className="btn btn--ghost btn--icon" disabled={pending} aria-label={'Snooze ' + card.title + ' until tomorrow'} title="Snooze until tomorrow (S)" onClick={onSnooze}><i className="ti ti-clock-pause" aria-hidden="true" /></button>
      <button className="btn btn--ghost btn--icon" disabled={pending} aria-label={'Dismiss ' + card.title} title="Dismiss" onClick={onDismiss}><i className="ti ti-x" aria-hidden="true" /></button>
    </div>
  </article>;
}
