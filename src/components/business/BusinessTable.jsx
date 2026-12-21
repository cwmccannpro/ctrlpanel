import { Link } from 'react-router-dom';
import { businessStats, money } from '../../lib/business.js';
import { projectPath } from '../../lib/projectRoutes.js';

/** One row per business with the numbers an agency checks first. Rows open the Business tab. */
export default function BusinessTable({ data, needs, projects, whose = 'all' }) {
  const projectOf = new Map(projects.map((p) => [p.id, p]));
  const rows = data.businesses.filter((b) => whose === 'all' || b.kind === whose);
  return (
    <table className="data-table biz-table">
      <thead><tr><th>Business</th><th>Leads</th><th>Pipeline</th><th>Won</th><th>Rating</th><th>Needs you</th></tr></thead>
      <tbody>
        {rows.map((b) => {
          const s = businessStats(data, { businessId: b.id });
          const open = needs.filter((n) => n.businessId === b.id).length;
          const project = projectOf.get(b.project_id);
          return (
            <tr key={b.id}>
              <td><Link className="biz-link" to={projectPath(b.project_id, 'business')}>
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
  );
}
