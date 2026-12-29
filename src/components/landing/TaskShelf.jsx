/** Tasks without a time yet. Each can be dragged onto the day or dropped into the next free slot. */
export default function TaskShelf({ tasks, onPlace, onDrag }) {
  return (
    <div className="lp-shelf" role="group" aria-label="To do">
      {!tasks.length && <p>Sent tasks land here. Drag one onto the day, or use <i className="ti ti-bolt" role="img" aria-label="the bolt button" /> for the next free slot.</p>}
      {tasks.map((task) => (
        <div className="lp-chip" key={task.id} data-task={task.id}>
          <span onPointerDown={(event) => onDrag(event, task)}>{task.title}{task.due && task.due !== 'Today' && <small>{task.due}</small>}</span>
          <button type="button" className="lp-plan" onClick={() => onPlace(task.id)} aria-label={`Plan ${task.title} in the next free slot`} title="Next free slot">
            <i className="ti ti-bolt" aria-hidden="true" />
          </button>
        </div>
      ))}
    </div>
  );
}
