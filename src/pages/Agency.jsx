import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import Spinner from '../components/shared/Spinner.jsx';
import BusinessNumbers from '../components/business/BusinessNumbers.jsx';
import BusinessNeeds from '../components/business/BusinessNeeds.jsx';
import { useWorkspace } from '../components/WorkspaceProvider.jsx';
import { useBusinessData } from '../lib/businessStore.js';
import { businessStats, money, needsAttention } from '../lib/business.js';
import '../styles/business.css';

/** Every business in one place: the numbers, who needs what, and a row per business. */
export default function Agency() {
  const data = useBusinessData();
  const { projects } = useWorkspace();
  const [filter, setFilter] = useState('all');
  const needs = useMemo(() => needsAttention(data), [data]);
  const total = useMemo(() => businessStats(data), [data]);
  const rows = data.businesses.filter((b) => filter === 'all' || b.kind === filter);
  const projectOf = new Map(projects.rows.map((p) => [p.id, p]));

  if (data.loading && !data.businesses.length) return <div className="placeholder"><Spinner large /></div>;
  return (
    <div className="agency fade-in">
      <header className="agency-head">
        <h1 className="page-title">Agency</h1>
        <div className="segmented segmented--xs" role="group" aria-label="Show">
          {[['all', 'All'], ['client', 'Clients'], ['own', 'Mine']].map(([id, label]) => (
            <button key={id} type="button" className={filter === id ? 'active' : ''} aria-pressed={filter === id} onClick={() => setFilter(id)}>{label}</button>
          ))}
        </div>
      </header>
      {data.error && <p className="project-error" role="alert">{data.error}</p>}
      {!data.businesses.length ? (
        <div className="placeholder">
          <i className="ti ti-building-store" />
          <h2>No businesses yet</h2>
          <p>Open a project and choose the Business tab to run it as a business.</p>
          <Link className="btn btn--accent" to="/projects">Go to Projects</Link>
        </div>
      ) : (
        <>
          <BusinessNumbers stats={total} />
          <div className="agency-grid">
            <section aria-label="Needs you"><BusinessNeeds items={needs.slice(0, 30)} businesses={data.businesses} /></section>
            <section aria-label="Businesses">
              <table className="data-table biz-table">
                <thead><tr><th>Business</th><th>Leads</th><th>Pipeline</th><th>Won</th><th>Rating</th><th>Needs you</th></tr></thead>
                <tbody>
                  {rows.map((b) => {
                    const s = businessStats(data, { businessId: b.id });
                    const open = needs.filter((n) => n.businessId === b.id).length;
                    const project = projectOf.get(b.project_id);
                    return (
                      <tr key={b.id}>
                        <td><Link className="biz-link" to={`/projects/${b.project_id}/business`}>
                          <span className="project-color-dot" style={{ '--pcolor': project?.color || 'var(--accent)' }} aria-hidden="true" /> {b.name}
                        </Link>{b.kind === 'own' && <span className="badge">mine</span>}</td>
                        <td>{s.leads}</td>
                        <td>{money(s.pipeline)}</td>
                        <td>{money(s.won)}</td>
                        <td>{s.rating ? `${s.rating}★ (${s.reviews})` : '—'}</td>
                        <td>{open || ''}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </section>
          </div>
        </>
      )}
    </div>
  );
}
