import Link from 'next/link';
import { appPath } from '@/lib/apps';
import { experience, projects } from '@/lib/content';
import { projectImages } from '@/lib/media';
import { Picture } from '../media/picture';

const work = experience.find((job) => job.role === 'Software Engineer II')!;

const entries = [
  ...projects
    .filter((project) => !project.hidden)
    .map((project) => ({
      title: project.title,
      meta: `${project.category} · ${project.period}`,
      summary: project.description,
      stack: project.coreStack ?? project.tags,
      href: project.href,
      appStoreHref: project.appStoreHref,
      image: `project-${project.title.toLowerCase().replaceAll(' ', '-')}`
    })),
  {
    title: 'Booking and checkout systems',
    meta: `Distributed backend · ${work.company}`,
    summary:
      'Distributed booking and checkout systems built with Java, AWS and GraphQL.',
    stack: ['Java', 'Dropwizard', 'AWS', 'GraphQL'],
    href: undefined,
    appStoreHref: undefined,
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
            {image && (
              <figure>
                <Picture
                  image={image}
                  sizes="(max-width: 767px) 100vw, 500px"
                />
                {image.placeholder && (
                  <figcaption className="muted">
                    Placeholder preview, not a screenshot
                  </figcaption>
                )}
              </figure>
            )}
            <div>
              <h2 className="title">{entry.title}</h2>
              <p className="muted">{entry.meta}</p>
              <p>{entry.summary}</p>
              <ul className="row" aria-label="Technology">
                {entry.stack.map((name) => (
                  <li className="tag" key={name}>
                    {name}
                  </li>
                ))}
              </ul>
              <div className="row">
                {entry.href ? (
                  <a
                    className="button button-primary"
                    href={entry.href}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Visit {entry.title}
                  </a>
                ) : (
                  <Link
                    className="button"
                    href={appPath('resume')}
                    scroll={false}
                  >
                    Experience in Résumé
                  </Link>
                )}
                {entry.appStoreHref && (
                  <a
                    className="button"
                    href={entry.appStoreHref}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    App Store
                  </a>
                )}
              </div>
            </div>
          </article>
        );
      })}
    </div>
  );
}
