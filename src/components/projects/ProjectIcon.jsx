import { KINDS, iconOf, kindOf } from '../../lib/projectKinds.js';
import { projectColor } from '../../lib/projectsOverview.js';

/** A project's, business's or channel's icon on its own colour. */
export default function ProjectIcon({ project }) {
  return (
    <span className="picon" style={{ '--pcolor': projectColor(project.color) }} title={KINDS[kindOf(project)].label}>
      <i className={`ti ${iconOf(project)}`} aria-hidden="true" />
    </span>
  );
}
