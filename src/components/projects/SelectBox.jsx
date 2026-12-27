/** The tick box on a list row. */
export default function SelectBox({ project, selected, onSelect }) {
  const on = selected.includes(project.id);
  return (
    <span role="cell" className="plist-check" onClick={(event) => event.stopPropagation()}>
      <input type="checkbox" checked={on} aria-label={`Select ${project.name}`}
        onChange={() => onSelect(on ? selected.filter((id) => id !== project.id) : [...selected, project.id])} />
    </span>
  );
}

/** The tick box in the list's heading. */
export function SelectAll({ rows, selected, onSelect, label }) {
  const all = rows.length > 0 && selected.length === rows.length;
  return (
    <span role="columnheader" className="plist-check">
      <input type="checkbox" checked={all} aria-label={label} ref={(el) => { if (el) el.indeterminate = selected.length > 0 && !all; }}
        onChange={() => onSelect(all ? [] : rows.map((project) => project.id))} />
    </span>
  );
}
