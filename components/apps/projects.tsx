import { experience, projects } from '@/lib/content';
import { projectImages } from '@/lib/media';
import { Picture } from '../media/picture';

const work = experience.find((job) => job.role === 'Software Engineer II')!;

const entries = [
  ...projects.map((project) => ({
    title: project.title,
    meta: `${project.category} · ${project.period}`,
    summary: project.description,
    highlights: project.highlights ?? [],
    stack: project.coreStack ?? project.tags,
    href: project.href,
    image: `project-${project.title.toLowerCase().replaceAll(' ', '-')}`
  })),
  {
    title: 'Booking and checkout systems',
    meta: `Distributed backend · ${work.company}`,
    summary: work.summary ?? '',
    highlights: work.highlights,
    stack: ['Java', 'Dropwizard', 'AWS', 'GraphQL'],
    href: undefined,
    image: 'project-cvent'
  }
];

export function ProjectsApp() {
  return (
    <div className="pad stack">
      {entries.map((entry) => {
        const image = projectImages.find((asset) => asset.id === entry.image);
        return (
          <article className="project" key={entry.title}>
            <div>
              <h2 className="title">{entry.title}</h2>
              <p className="muted">{entry.meta}</p>
              <p>{entry.summary}</p>
              <ul className="bullets">
                {entry.highlights.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
              <ul className="row" aria-label="Technology">
                {entry.stack.map((name) => (
                  <li className="tag" key={name}>
                    {name}
                  </li>
                ))}
              </ul>
              {entry.href && (
                <a
                  className="button button-primary"
                  href={entry.href}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Visit {entry.title}
                </a>
              )}
            </div>
            {image && (
              <figure>
                <Picture
                  image={image}
                  sizes="(max-width: 767px) 100vw, 340px"
                />
                {image.placeholder && (
                  <figcaption className="muted">
                    Placeholder preview, not a screenshot
                  </figcaption>
                )}
              </figure>
            )}
          </article>
        );
      })}
    </div>
  );
}
