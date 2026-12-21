import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useToast } from '../Toaster.jsx';
import { money, stagesOf } from '../../lib/business.js';
import { moveDeal } from '../../lib/businessStore.js';
import { todoColumnPath } from '../../lib/links.js';
import BusinessDealAdd from './BusinessDealAdd.jsx';

const days = (iso) => Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 86400000));

/** Deals by stage. Drag a card (or use its stage menu) to move it; automations react on the server. */
export default function BusinessPipeline({ business, project, data, onOpenContact }) {
  const toast = useToast();
  const [dragging, setDragging] = useState(null);
  const [over, setOver] = useState(null);
  const stages = stagesOf(business);
  const names = new Map(data.contacts.map((c) => [c.id, c.name || c.email || c.phone]));
  const deals = data.deals.filter((d) => d.business_id === business.id);

  async function move(deal, stage) {
    if (!deal || deal.stage === stage) return;
    try {
      await moveDeal(business, deal, stage);
      toast({ message: `Moved to ${stage}`, action: { label: 'Undo', onClick: () => moveDeal(business, { ...deal, stage }, deal.stage).then(data.reload) } });
      data.reload();
    } catch (error) {
      toast({ tone: 'error', message: error.message });
    }
  }

  return (
    <section className="biz-pipeline" aria-label="Pipeline">
      <BusinessDealAdd business={business} onAdded={data.reload} />
      <div className="kanban biz-kanban">
        {stages.map((stage) => {
          const cards = deals.filter((d) => d.stage === stage);
          const total = cards.reduce((sum, d) => sum + (Number(d.value) || 0), 0);
          return (
            <div key={stage} className={`kanban-col biz-col${over === stage ? ' is-over' : ''}`}
              onDragOver={(e) => { if (dragging) { e.preventDefault(); setOver(stage); } }}
              onDragLeave={() => setOver((s) => (s === stage ? null : s))}
              onDrop={(e) => { e.preventDefault(); setOver(null); move(deals.find((d) => d.id === dragging), stage); setDragging(null); }}>
              <div className="kanban-col-head">
                <span>{stage}</span>
                <span className="kanban-col-count">{cards.length}{total ? ` · ${money(total)}` : ''}</span>
              </div>
              {cards.map((deal) => (
                <article key={deal.id} className="kanban-card biz-deal" draggable
                  onDragStart={(e) => { setDragging(deal.id); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', deal.id); }}
                  onDragEnd={() => { setDragging(null); setOver(null); }}>
                  <button type="button" className="biz-deal-open" onClick={() => deal.contact_id && onOpenContact(deal.contact_id)}>
                    <span className="kanban-card-title">{names.get(deal.contact_id) || deal.title || 'Deal'}</span>
                  </button>
                  <div className="kanban-card-meta">
                    {Number(deal.value) > 0 && <span>{money(deal.value)}</span>}
                    <span title="Days in this stage">{days(deal.stage_changed_at || deal.created_at)}d</span>
                    {deal.task_id && project.todo_board_id && (
                      <Link to={todoColumnPath(project.todo_board_id, project.todo_column_name, deal.task_id)} title="Open the linked task" aria-label="Open the linked task"><i className="ti ti-checkbox" /></Link>
                    )}
                    <select className="biz-deal-stage" aria-label="Move to stage" value={deal.stage} onChange={(e) => move(deal, e.target.value)}>
                      {stages.map((s) => <option key={s}>{s}</option>)}
                    </select>
                  </div>
                </article>
              ))}
            </div>
          );
        })}
      </div>
    </section>
  );
}
