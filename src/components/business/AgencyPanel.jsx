import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useBusinessData } from '../../lib/businessStore.js';
import { needsAttention } from '../../lib/business.js';
import BusinessNeeds from './BusinessNeeds.jsx';
import '../../styles/business.css';

/** Dashboard panel: what every business needs from you, most urgent first. */
export default function AgencyPanel({ cfg = {} }) {
  const data = useBusinessData();
  const items = useMemo(() => needsAttention(data), [data]);
  if (data.loading && !data.businesses.length) return <p className="biz-empty">Loading…</p>;
  if (!data.businesses.length) return <p className="biz-empty"><Link to="/projects?new=business">New business</Link></p>;
  return (
    <div className="biz-panel">
      <BusinessNeeds items={items.slice(0, cfg.limit || 8)} businesses={data.businesses} />
      {items.length > (cfg.limit || 8) && <Link className="dash2-link" to="/projects?kind=business">+{items.length - (cfg.limit || 8)} more</Link>}
    </div>
  );
}
