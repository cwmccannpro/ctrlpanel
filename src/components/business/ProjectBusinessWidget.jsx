import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useBusinessData } from '../../lib/businessStore.js';
import { businessStats, needsAttention } from '../../lib/business.js';
import { projectPath } from '../../lib/projectRoutes.js';
import BusinessNumbers from './BusinessNumbers.jsx';
import BusinessNeeds from './BusinessNeeds.jsx';
import '../../styles/business.css';

/** Project dashboard widget: this business's numbers and what it needs from you. */
export default function ProjectBusinessWidget({ project }) {
  const data = useBusinessData({ projectId: project.id });
  const { business } = data;
  const stats = useMemo(() => (business ? businessStats(data, { businessId: business.id }) : null), [data, business]);
  const needs = useMemo(() => needsAttention(data), [data]);
  if (data.loading && !business) return null;
  if (!business) return <Link className="project-widget-link" to={projectPath(project.id, 'business')}>Turn on business tools<i className="ti ti-arrow-right" /></Link>;
  return <>
    <BusinessNumbers stats={stats} compact />
    <BusinessNeeds items={needs.slice(0, 4)} businesses={data.businesses} />
    <Link className="project-widget-link" to={projectPath(project.id, 'business')}>Open Business<i className="ti ti-arrow-right" /></Link>
  </>;
}
