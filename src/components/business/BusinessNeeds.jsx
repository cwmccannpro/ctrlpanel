import { Link } from 'react-router-dom';

/** "Needs you" queue. With `businesses`, each row names and links its business (Agency view). */
export default function BusinessNeeds({ items, businesses, onOpenContact, onReviews }) {
  const names = new Map((businesses || []).map((b) => [b.id, b]));
  if (!items.length) return <p className="biz-empty"><i className="ti ti-circle-check" aria-hidden="true" /> All caught up</p>;
  return (
    <ul className="biz-needs">
      {items.map((item) => {
        const owner = names.get(item.businessId);
        const content = (
          <>
            <i className={`ti ${item.icon}`} aria-hidden="true" />
            <span className="biz-needs-title">{item.title}</span>
            <span className="biz-needs-detail">{owner ? `${owner.name} · ` : ''}{item.detail}</span>
          </>
        );
        if (owner) {
          const view = item.kind === 'review' ? 'reviews' : item.kind === 'message' ? 'contacts' : 'pipeline';
          return <li key={item.id}><Link className={`biz-needs-row biz-needs-row--${item.kind}`} to={`/projects/${owner.project_id}/business?view=${view}`}>{content}</Link></li>;
        }
        const onClick = item.kind === 'review' ? onReviews : item.contactId ? () => onOpenContact?.(item.contactId) : undefined;
        return <li key={item.id}><button type="button" className={`biz-needs-row biz-needs-row--${item.kind}`} onClick={onClick} disabled={!onClick}>{content}</button></li>;
      })}
    </ul>
  );
}
