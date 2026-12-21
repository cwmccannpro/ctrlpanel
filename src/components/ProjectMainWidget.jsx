import { DashboardTasks, PANELS, PANELS_BY_ID } from './dashboardPanels.jsx';
import { UsageProvider } from './AgentUsage.jsx';
import '../styles/widgets.css';

/** Main-dashboard widgets a project dashboard can add (debt stays out, as on the main dashboard). */
export const MAIN_WIDGETS = PANELS.filter((panel) => panel.id !== 'finance_debt')
  .map((panel) => (panel.id === 'networth' ? { ...panel, title: 'Total Assets' } : panel));

/**
 * A main-dashboard widget placed on a project dashboard. Loaded on demand, so projects that
 * only use project widgets never download the main dashboard's panels.
 */
export default function ProjectMainWidget({ id, cfg, onCfg }) {
  const def = PANELS_BY_ID[id];
  if (!def || id === 'finance_debt') return <p className="project-widget-empty">This widget is no longer available.</p>;
  const { Component } = def;
  let body = <Component cfg={cfg} onCfg={onCfg} hasToday={false} />;
  if (def.usesTasks) body = <DashboardTasks>{body}</DashboardTasks>;
  if (def.usesAgentUsage) body = <UsageProvider enabled>{body}</UsageProvider>;
  return <div className="project-main-widget">{body}</div>;
}
