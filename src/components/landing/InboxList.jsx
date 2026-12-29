export default function InboxList({ messages, taken, leads, onTask, onLead }) {
  return (
    <section className="lp-inbox" aria-label="Combined inbox">
      <header><h2>Inbox</h2><span>Email, DMs and texts together</span></header>
      <ul>
        {messages.map((message) => (
          <li key={message.id} data-message={message.id}>
            <i className={`ti ${message.icon}`} role="img" aria-label={message.via} title={message.via} />
            <div>
              <p><strong>{message.from}</strong><time>{message.time}</time></p>
              <p>{message.subject}</p>
              <p>{message.text}</p>
              <div className="lp-message-actions">
                <button type="button" aria-disabled={taken.includes(message.id)} onClick={() => !taken.includes(message.id) && onTask(message)} aria-label={`Make a task from ${message.from}'s message`}>
                  <i className="ti ti-checkbox" aria-hidden="true" />{taken.includes(message.id) ? 'Task added' : 'Task'}
                </button>
                <button type="button" aria-disabled={leads.includes(message.id)} onClick={() => !leads.includes(message.id) && onLead(message)} aria-label={`Add ${message.from} as a lead`}>
                  <i className="ti ti-user-plus" aria-hidden="true" />{leads.includes(message.id) ? 'Lead added' : 'Lead'}
                </button>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
