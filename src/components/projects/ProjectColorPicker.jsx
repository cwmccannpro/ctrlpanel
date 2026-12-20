import { PROJECT_COLORS, projectColor } from '../../lib/projectsOverview.js';

/** Swatch radio group for a project's own colour (identifies it in lists; separate from the app accent). */
export default function ProjectColorPicker({ value, onChange, disabled = false }) {
  const current = projectColor(value);
  return (
    <fieldset className="pcolor" disabled={disabled}>
      <legend className="field-label">Colour</legend>
      <div className="pcolor-swatches" role="radiogroup" aria-label="Project colour">
        {PROJECT_COLORS.map((color) => (
          <button key={color} type="button" role="radio" aria-checked={current === color} aria-label={color}
            className={`pcolor-swatch${current === color ? ' is-on' : ''}`} style={{ '--swatch': color }}
            onClick={() => onChange(color)} />
        ))}
      </div>
    </fieldset>
  );
}
