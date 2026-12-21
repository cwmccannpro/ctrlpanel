import ProjectCard from './ProjectCard.jsx';

/** Card grid: description, goal, next task and signals for each project. */
export default function ProjectsGrid({ projects, ...cardProps }) {
  return (
    <div className="pgrid">
      {projects.map((project) => <ProjectCard key={project.id} project={project} {...cardProps} />)}
    </div>
  );
}
