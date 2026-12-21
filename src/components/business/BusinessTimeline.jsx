const ICONS = { note: 'ti-note', email: 'ti-mail', sms: 'ti-message', form: 'ti-forms', stage: 'ti-arrow-right', task: 'ti-checkbox', review: 'ti-star', review_request: 'ti-star', automation: 'ti-bolt', call: 'ti-phone' };
const when = (iso) => new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

/** Newest first. A sent email/text shows its delivery state from the outbox. */
export default function BusinessTimeline({ activities, messages = [] }) {
  const status = new Map(messages.map((m) => [m.id, m]));
  if (!activities.length) return <p className="biz-empty">Nothing here yet.</p>;
  return (
    <ol className="biz-timeline">
      {[...activities].sort((a, b) => new Date(b.at) - new Date(a.at)).map((a) => {
        const message = a.meta?.message_id && status.get(a.meta.message_id);
        return (
          <li key={a.id} className={`biz-event biz-event--${a.direction || 'none'}`}>
            <i className={`ti ${ICONS[a.kind] || 'ti-point'}`} aria-hidden="true" />
            <div>
              <div className="biz-event-head">
                <strong>{a.summary}</strong>
                {message && <span className={`badge biz-status biz-status--${message.status}`} title={message.error || ''}>{message.status}</span>}
                <time dateTime={a.at}>{when(a.at)}</time>
              </div>
              {a.body && <p className="biz-event-body">{a.body}</p>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
