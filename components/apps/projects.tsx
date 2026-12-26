'use client';

import Link from 'next/link';
import { useEffect, useRef } from 'react';
import { appPath } from '@/lib/apps';
import { films } from '@/lib/media';
import {
  findProject,
  type Project,
  projects,
  type Shot,
  type Tier
} from '@/lib/projects';

export function ProjectsApp({ selected }: { selected?: string }) {
  const project = findProject(selected);
  const top = useRef<HTMLDivElement>(null);
  const shown = useRef(selected);

  // Moving between the list and a project starts at the top.
  useEffect(() => {
    if (shown.current === selected) return;
    shown.current = selected;
    top.current?.closest('.window-body')?.scrollTo(0, 0);
    if (!window.matchMedia('(min-width: 768px)').matches) {
      window.scrollTo(0, 0);
    }
  }, [selected]);

  return (
    <div className="projects" ref={top}>
      {project ? <ProjectPage project={project} /> : <Showcase />}
    </div>
  );
}

function Showcase() {
  return (
    <div className="pad stack">
      <p className="lead">
        Products and systems I’ve built outside of work. Each project page
        covers the problem, the architecture, the decisions and the limits.
      </p>
      <div className="showcase">
        {projects.map((project) => (
          <article className="card" data-tier={project.tier} key={project.slug}>
            <Link
              className="card-visual"
              href={appPath('projects', project.slug)}
              scroll={false}
              tabIndex={-1}
              aria-hidden="true"
            >
              {project.cover ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={project.cover.src}
                  alt=""
                  width={project.cover.width}
                  height={project.cover.height}
                  loading="lazy"
                />
              ) : (
                <span className="card-flow">
                  {project.architecture.map((tier) => (
                    <span key={tier.label}>{tier.nodes.join(' · ')}</span>
                  ))}
                </span>
              )}
            </Link>
            <div className="card-body">
              <p className="status-line">
                {project.tier} · {project.status}
              </p>
              <h2 className="title">{project.name}</h2>
              <p>{project.tagline}</p>
              <p className="card-outcome">{project.outcome}</p>
              <Tags names={project.stack} />
              <Link
                className="button button-primary"
                href={appPath('projects', project.slug)}
                scroll={false}
              >
                View the {project.name} project
              </Link>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}

function ProjectPage({ project }: { project: Project }) {
  const film = films.find(({ id }) => id === project.film?.id);
  const related = findProject(project.related?.slug);
  const shots = [...(project.cover ? [project.cover] : []), ...project.shots];
  return (
    <article className="pad stack case">
      <Link className="back" href={appPath('projects')} scroll={false}>
        ← All projects
      </Link>
      <header className="stack">
        <p className="status-line">
          {project.tier} · {project.status}
        </p>
        <h1>{project.name}</h1>
        {project.positioning && <p className="title">{project.positioning}</p>}
        <p className="lead">{project.tagline}</p>
        <p className="card-outcome">{project.outcome}</p>
        <Tags names={project.stack} />
        {(project.links.length > 0 || film) && (
          <div className="row">
            {project.links.map((link) => (
              <a
                className="button button-primary"
                href={link.href}
                key={link.href}
                target="_blank"
                rel="noopener noreferrer"
              >
                {link.label}
              </a>
            ))}
            {film && (
              <Link className="button" href={appPath('films', film.id)}>
                {project.film!.label}
              </Link>
            )}
          </div>
        )}
      </header>
      {shots.length > 0 && <Shots shots={shots} name={project.name} />}
      <Architecture tiers={project.architecture} name={project.name} />
      <div className="case-text stack">
        {project.sections.map((section) => (
          <section key={section.title}>
            <h2>{section.title}</h2>
            {section.paragraphs?.map((text) => (
              <p key={text}>{text}</p>
            ))}
            {section.bullets && (
              <ul className="bullets">
                {section.bullets.map((text) => (
                  <li key={text}>{text}</li>
                ))}
              </ul>
            )}
          </section>
        ))}
      </div>
      {related && (
        <aside className="related">
          <p>{project.related!.note}</p>
          <Link
            className="button"
            href={appPath('projects', related.slug)}
            scroll={false}
          >
            Read about {related.name}
          </Link>
        </aside>
      )}
    </article>
  );
}

function Tags({ names }: { names: string[] }) {
  return (
    <ul className="row" aria-label="Technology">
      {names.map((name) => (
        <li className="tag" key={name}>
          {name}
        </li>
      ))}
    </ul>
  );
}

function Shots({ shots, name }: { shots: Shot[]; name: string }) {
  return (
    // Scrolls sideways on narrow screens, so it must be reachable by keyboard.
    <div
      className="shots"
      role="group"
      aria-label={`${name} screenshots`}
      tabIndex={0}
    >
      {shots.map((shot) => (
        <figure key={shot.src}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={shot.src}
            alt={shot.alt}
            width={shot.width}
            height={shot.height}
            loading="lazy"
          />
          <figcaption className="muted">{shot.caption}</figcaption>
        </figure>
      ))}
    </div>
  );
}

function Architecture({ tiers, name }: { tiers: Tier[]; name: string }) {
  return (
    <section aria-label={`${name} architecture`}>
      <h2 className="section-title">Architecture</h2>
      <ol className="diagram">
        {tiers.map((tier) => (
          <li key={tier.label}>
            <span className="diagram-label">{tier.label}</span>
            <ul>
              {tier.nodes.map((node) => (
                <li key={node}>{node}</li>
              ))}
            </ul>
          </li>
        ))}
      </ol>
    </section>
  );
}
