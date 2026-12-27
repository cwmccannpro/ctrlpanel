import { useId, useState } from 'react';
import { KINDS, PROJECT_ICONS } from '../../lib/projectKinds.js';
import { projectColor } from '../../lib/projectsOverview.js';
import ProjectIcon from './ProjectIcon.jsx';

/** Shows the current icon; opens a searchable grid to pick another. The kind's default comes first. */
export default function ProjectIconPicker({ value, kind, color, onChange, disabled = false }) {
  const panel = useId();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const standard = KINDS[kind].icon;
  const words = query.trim().toLowerCase();
  const icons = [...PROJECT_ICONS].sort((a, b) => (b.id === standard) - (a.id === standard))
    .filter((icon) => !words || icon.label.includes(words) || icon.id.includes(words));
  return (
    <fieldset className="pcolor" style={{ '--pcolor': projectColor(color) }} disabled={disabled}>
      <legend className="field-label">Icon</legend>
      <button type="button" className="picker-toggle" aria-expanded={open} aria-controls={open ? panel : undefined} onClick={() => setOpen(!open)}>
        <ProjectIcon project={{ kind, color, icon: value }} />
        <span>{open ? 'Done' : 'Change icon'}{value === standard && <small> · {KINDS[kind].label.toLowerCase()} default</small>}</span>
      </button>
      {open && (
        <div className="picker-panel" id={panel}>
          <input className="input" type="search" value={query} placeholder="Search icons" aria-label="Search icons" onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => { if (event.key === 'Enter') event.preventDefault(); }} />
          {icons.length ? (
            <div className="picker-grid" role="group" aria-label="Icons">
              {icons.map((icon) => (
                <button key={icon.id} type="button" className={icon.id === value ? 'is-on' : ''} aria-pressed={icon.id === value}
                  title={icon.label + (icon.id === standard ? ' (default)' : '')} aria-label={icon.label} onClick={() => onChange(icon.id)}>
                  <i className={`ti ${icon.id}`} aria-hidden="true" />
                </button>
              ))}
            </div>
          ) : <p className="picker-empty">No icon matches “{query}”.</p>}
        </div>
      )}
    </fieldset>
  );
}
