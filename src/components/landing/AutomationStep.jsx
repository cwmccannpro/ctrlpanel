/** What one workflow step produces, filled in with the sample customer. */
export default function AutomationStep({ step }) {
  if (step.type === 'create_task') {
    return <div className="lp-out is-task"><i className="ti ti-square" aria-hidden="true" /><p>{step.title}<small>{step.priority} priority, due today</small></p></div>;
  }
  if (step.type === 'move_stage') {
    return <div className="lp-out is-move"><span>New lead</span><i className="ti ti-arrow-right" role="img" aria-label="to" /><strong>{step.stage}</strong></div>;
  }
  if (step.type === 'send_email') {
    return <div className="lp-out is-email"><strong>{step.title}</strong>{step.body.split('\n\n').map((line) => <p key={line}>{line}</p>)}</div>;
  }
  if (step.type === 'draft_review_reply') {
    return <div className="lp-out is-email"><strong>Tom Becker left 5 stars</strong><p>Thank you, Tom. Glad it is running quietly. Call us any time it needs a check.</p><small>Waits for your approval</small></div>;
  }
  return <div className="lp-out is-text"><p>{step.body}</p></div>;
}
