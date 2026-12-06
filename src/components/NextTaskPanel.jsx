import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { aiApi } from '../lib/api.js';
import '../styles/nextTask.css';

export default function NextTaskPanel() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const refreshVersion = useRef(0);
  const { review, enabled, status } = data || {};

  useEffect(() => {
    const controller = new AbortController();
    const load = () => {
      if (document.visibilityState !== 'visible') return;
      const version = ++refreshVersion.current;
      return aiApi.workspaceReview({ signal: controller.signal })
      .then((result) => {
        if (controller.signal.aborted || version !== refreshVersion.current) return;
        setData(result);
        setError('');
      })
      .catch((failure) => {
        if (!controller.signal.aborted && version === refreshVersion.current) setError(failure.message);
      });
    };
    load();
    const timer = enabled && window.setInterval(load, status === 'running' ? 5000 : 60000);
    window.addEventListener('focus', load);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      window.removeEventListener('focus', load);
    };
  }, [attempt, enabled, status]);

  async function refresh() {
    setError('');
    setRefreshing(true);
    ++refreshVersion.current;
    try {
      const result = await aiApi.refreshWorkspaceReview();
      ++refreshVersion.current;
      setData(result);
    }
    catch (failure) { setError(failure.message); }
    finally { setRefreshing(false); }
  }

  const task = review?.nextTask;
  const running = refreshing || status === 'running';
  return (
    <div className="dash2-next-task" aria-busy={running || (!data && !error)}>
      <div className="spread">
        <div className="dash2-panel-title">Suggested next task</div>
        {enabled && <button type="button" className="btn btn-ghost btn-sm" onClick={refresh} disabled={running}
          aria-label="Run workspace review">
          <i className="ti ti-refresh" aria-hidden="true" /> {refreshing ? 'Reviewing…' : 'Run review'}
        </button>}
      </div>
      {error && <div className="dash2-empty" role="alert">
        {error} {!data && <button className="btn btn-ghost btn-sm" onClick={() => setAttempt((value) => value + 1)}>Retry</button>}
      </div>}
      {!data && !error && <div className="dash2-empty">Loading workspace review…</div>}
      {enabled === false && <div className="dash2-empty">Kimi workspace reviews aren’t enabled for this account.</div>}
      {enabled && (
        <>
          {running && <div className="dash2-empty" role="status">Kimi is reviewing your workspace…</div>}
          {status === 'failed' && !refreshing && <div className="dash2-empty" role="status">The latest review failed. Run a new review to try again.</div>}
          {!review && status === 'empty' && !refreshing && <div className="dash2-empty">Reviews run at 8 AM and 9 PM Eastern. Run one now to get your first suggestion.</div>}
          {task && <div className="list-row">
            <div>
              <div className="list-row-title">{task.title}</div>
              <p className="list-row-meta">{task.reason}</p>
              <Link to={task.path}>Open {task.source}</Link>
              {task.minutes && <span className="list-row-meta"> · About {task.minutes} min</span>}
            </div>
          </div>}
          {review && !task && <div className="dash2-empty">Kimi found no next task in this review.</div>}
          {review && <details>
            <summary className="list-row-meta">Workspace review · {new Date(review.reviewedAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}</summary>
            <p className="body-text">{review.summary}</p>
            {!!review.coverage.unavailable.length && <p className="list-row-meta">Unavailable sources · {review.coverage.unavailable.join(', ')}</p>}
            {!!review.coverage.limited.length && <p className="list-row-meta">Sampled sources · {review.coverage.limited.join(', ')}</p>}
          </details>}
        </>
      )}
    </div>
  );
}
