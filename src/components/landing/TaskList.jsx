import { useState } from 'react';
import Icon from './DemoIcon.jsx';

export default function TaskList({ title, tasks, onCheck, onAdd, project }) {
  const [draft, setDraft] = useState('');
  const done = tasks.filter(t => t.done).length;

  return (
    <section className="lp-tasks">
      <h3>
        <Icon name={project ? 'Projects' : 'tasks'} />{title}
        <small aria-live="polite">{done} / {tasks.length}</small>
      </h3>
      <div className="lp-meter"><span style={{ width: (100 * done / tasks.length) + '%' }} /></div>
      {tasks.map(t => (
        <button key={t.id} className="lp-tick" aria-pressed={t.done} onClick={() => onCheck(t.id)}>
          <span><Icon name="tick" /></span>
          <span>{t.title}</span>
        </button>
      ))}
      <form className="lp-add" onSubmit={e => {
        e.preventDefault();
        if (!draft.trim()) return;
        onAdd(draft.trim(), project);
        setDraft('');
      }}>
        <Icon name="plus" />
        <input placeholder="Add a task" aria-label={'Add a task to ' + title} maxLength={72}
          autoComplete="off" value={draft} onChange={e => setDraft(e.target.value)} />
        {draft.trim() && <button aria-label="Add task"><Icon name="enter" /></button>}
      </form>
    </section>
  );
}
