/** Appears above a list while rows are ticked. */
export default function SelectionBar({ count, onClear, onDelete }) {
  if (!count) return null;
  return (
    <div className="pselection" role="toolbar" aria-label="Selected rows">
      <span aria-live="polite">{count} selected</span>
      <button type="button" className="btn btn--sm btn--ghost" onClick={onClear}>Clear</button>
      <button type="button" className="btn btn--sm btn--danger" onClick={onDelete}><i className="ti ti-trash" aria-hidden="true" /> Delete</button>
    </div>
  );
}
