import { EXAMPLES, readTask } from '../../lib/landingDemo.js';

export default function QuickSend({ text, day, onText, onSend }) {
  const task = readTask(text, day);
  return (
    <div className="lp-send">
      <form onSubmit={(event) => { event.preventDefault(); onSend(text); }}>
        <i className="ti ti-plus" aria-hidden="true" />
        <input value={text} maxLength={90} onChange={(event) => onText(event.target.value)} autoComplete="off" enterKeyHint="send"
          aria-label="Quick task" placeholder="Add a task: Call Dana @fri !high" />
        <span className="lp-read" aria-hidden="true">
          {task?.due && <b>{task.due}</b>}
          {/!\w/.test(text) && task && task.priority !== 'Medium' && <b>{task.priority}</b>}
        </span>
        <button className="lp-action" aria-disabled={!task}>Send</button>
      </form>
      <div className="lp-examples" role="group" aria-label="Example tasks">
        <span>Try</span>
        {EXAMPLES.map((line) => <button key={line} type="button" onClick={() => onSend(line)}>{line}</button>)}
      </div>
    </div>
  );
}
