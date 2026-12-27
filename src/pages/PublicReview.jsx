import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { publicApi } from '../lib/businessStore.js';
import '../styles/businessPublic.css';

/**
 * A review request at /r/:token. Everyone sees the Google button: Google's rules forbid
 * steering only happy customers there. A low score also gets a private feedback box.
 */
export default function PublicReview() {
  const { token } = useParams();
  const [page, setPage] = useState(null);
  const [error, setError] = useState('');
  const [score, setScore] = useState(0);
  const [feedback, setFeedback] = useState('');
  const [sent, setSent] = useState(false);

  useEffect(() => {
    publicApi.review(token).then((p) => { setPage(p); setScore(p.score || 0); setSent(p.feedback_sent); document.title = p.business; }).catch((e) => setError(e.message));
  }, [token]);

  const rate = (value) => { setScore(value); publicApi.rate(token, { score: value }).catch(() => null); };
  const openGoogle = () => { publicApi.rate(token, { clicked: true }).catch(() => null); };
  async function sendFeedback(event) {
    event.preventDefault();
    try { await publicApi.rate(token, { score, feedback }); setSent(true); } catch (e) { setError(e.message); }
  }

  return (
    <main className="pub">
      <div className="pub-card pub-card--center">
        {error && <p className="pub-error">{error}</p>}
        {!page && !error && <p className="pub-muted">Loading…</p>}
        {page && (
          <>
            <h1>How was your experience with {page.business}?</h1>
            <div className="pub-stars" role="radiogroup" aria-label="Your rating">
              {[1, 2, 3, 4, 5].map((n) => (
                <button key={n} type="button" role="radio" aria-checked={score === n} aria-label={`${n} star${n > 1 ? 's' : ''}`}
                  className={n <= score ? 'on' : ''} onClick={() => rate(n)}>★</button>
              ))}
            </div>
            {score > 0 && score <= 3 && !sent && (
              <form className="pub-feedback" onSubmit={sendFeedback}>
                <label className="pub-field"><span>We're sorry. Tell us what went wrong and we'll make it right.</span>
                  <textarea rows={4} value={feedback} onChange={(e) => setFeedback(e.target.value)} maxLength={2000} required />
                </label>
                <button type="submit" disabled={!feedback.trim()}>Send to {page.business}</button>
              </form>
            )}
            {sent && <p className="pub-muted">Thank you. {page.business} will be in touch{page.phone ? `, or call ${page.phone}` : ''}.</p>}
            {score > 0 && page.review_url && (
              <a className="pub-google" href={page.review_url} target="_blank" rel="noopener noreferrer" onClick={openGoogle}>
                {score >= 4 ? 'Share it on Google' : 'Leave a Google review'}
              </a>
            )}
          </>
        )}
      </div>
    </main>
  );
}
