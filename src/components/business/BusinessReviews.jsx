import { useState } from 'react';
import { useToast } from '../Toaster.jsx';
import { businessApi } from '../../lib/businessStore.js';
import BusinessGoogle from './BusinessGoogle.jsx';
import { BUSINESS_OUTBOUND_ENABLED } from '../../lib/business.js';

const stars = (n) => (n ? '★'.repeat(n) + '☆'.repeat(5 - n) : '');

/** Google reviews with AI-drafted replies, plus how review requests are doing. */
export default function BusinessReviews({ business, data }) {
  const toast = useToast();
  const [drafts, setDrafts] = useState({});
  const [busy, setBusy] = useState(null);
  const reviews = data.reviews.filter((r) => r.business_id === business.id)
    .sort((a, b) => (a.reply_status === 'posted') - (b.reply_status === 'posted') || new Date(b.reviewed_at || b.created_at) - new Date(a.reviewed_at || a.created_at));
  const requests = data.requests.filter((r) => r.business_id === business.id);
  const funnel = [
    ['Sent', requests.length], ['Opened', requests.filter((r) => r.opened_at).length],
    ['Rated', requests.filter((r) => r.score).length], ['To Google', requests.filter((r) => r.clicked_at).length],
  ];
  const feedback = requests.filter((r) => r.feedback);
  const names = new Map(data.contacts.map((c) => [c.id, c.name]));

  async function act(id, fn) {
    setBusy(id);
    try { await fn(); await data.reload(); } catch (error) { toast({ tone: 'error', message: error.message }); }
    setBusy(null);
  }
  const draft = (review) => act(review.id, async () => {
    const result = await businessApi.draftReply(business.id, review.id);
    setDrafts((d) => ({ ...d, [review.id]: result.draft }));
  });
  const post = (review) => act(review.id, async () => {
    await businessApi.google.reply(business.id, review.id, drafts[review.id] ?? review.draft_reply ?? '');
    toast('Reply posted on Google');
  });

  return (
    <section className="biz-reviews" aria-label="Reviews">
      <BusinessGoogle business={business} onSynced={data.reload} />
      {!BUSINESS_OUTBOUND_ENABLED && <p className="biz-note">You can draft replies. Posting to Google is paused pending verification.</p>}
      <div className="biz-funnel" aria-label="Review requests">
        {funnel.map(([label, value]) => <div key={label}><strong>{value}</strong><span>{label}</span></div>)}
      </div>
      {feedback.length > 0 && (
        <ul className="biz-feedback">
          {feedback.map((r) => <li key={r.id}><span className="biz-stars">{stars(r.score)}</span> <strong>{names.get(r.contact_id) || 'Customer'}</strong> {r.feedback}</li>)}
        </ul>
      )}
      {reviews.length === 0 ? (
        <p className="biz-empty"><i className="ti ti-star" aria-hidden="true" /> Google reviews appear here once the business profile is connected.</p>
      ) : (
        <ul className="biz-review-list">
          {reviews.map((r) => {
            const value = drafts[r.id] ?? r.draft_reply ?? '';
            return (
              <li key={r.id} className={`biz-review${r.reply_status === 'posted' ? ' is-done' : ''}`}>
                <div className="biz-review-head">
                  <span className="biz-stars" aria-label={`${r.rating} stars`}>{stars(r.rating)}</span>
                  <strong>{r.author || 'Google user'}</strong>
                  {r.reviewed_at && <time className="biz-muted">{new Date(r.reviewed_at).toLocaleDateString()}</time>}
                </div>
                {r.body && <p>{r.body}</p>}
                {r.reply_status === 'posted' ? (
                  <p className="biz-reply"><i className="ti ti-corner-down-right" aria-hidden="true" /> {r.reply}</p>
                ) : (
                  <div className="biz-reply-edit">
                    <textarea className="input" rows={2} placeholder="Write a reply" value={value} onChange={(e) => setDrafts((d) => ({ ...d, [r.id]: e.target.value }))} />
                    <div className="biz-actions">
                      <button className="btn btn--sm" type="button" disabled={busy === r.id} onClick={() => draft(r)}><i className="ti ti-sparkles" /> Draft</button>
                      {BUSINESS_OUTBOUND_ENABLED && <button className="btn btn--sm btn--accent" type="button" disabled={busy === r.id || !value.trim()} onClick={() => post(r)}>Post reply</button>}
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
