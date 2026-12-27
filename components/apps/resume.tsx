'use client';

import {
  education,
  experience,
  person,
  resumeHeadline,
  resumePdf,
  resumeProjects,
  skills
} from '@/lib/content';

const short = (url: string) => url.replace(/^https:\/\/(www\.)?/, '');

// Also the source of the PDF: `pnpm resume:pdf` prints this page.
export function ResumeApp() {
  return (
    <div className="pad resume">
      <div className="row no-print">
        <a className="button button-primary" href={resumePdf} download>
          Download PDF
        </a>
        <button type="button" className="button" onClick={() => window.print()}>
          Print
        </button>
      </div>
      <header>
        <h2 className="resume-name">{person.name}</h2>
        <p className="resume-role">{resumeHeadline}</p>
        <p className="resume-location">{person.location}</p>
        <ul className="resume-contact">
          <li>
            <a href={`mailto:${person.email}`}>{person.email}</a>
          </li>
          {[person.links.site, person.links.github, person.links.linkedin].map(
            (url) => (
              <li key={url}>
                <a href={url}>{short(url)}</a>
              </li>
            )
          )}
        </ul>
      </header>
      <section>
        <h2 className="section-title">Experience</h2>
        {experience.map((job) => (
          <article className="job" key={job.role}>
            <div className="row between">
              <h3>
                {job.role}, {job.company}
              </h3>
              <span className="muted">
                {job.range} · {job.location}
              </span>
            </div>
            <ul className="bullets">
              {job.highlights.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </article>
        ))}
      </section>
      <section>
        <h2 className="section-title">Selected independent projects</h2>
        {resumeProjects.map((project) => (
          <article className="job" key={project.name}>
            <h3>
              {project.name}{' '}
              <span className="muted resume-stack">
                {project.stack.replaceAll(', ', ' · ')}
              </span>
            </h3>
            <ul className="bullets">
              {project.highlights.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </article>
        ))}
      </section>
      <section>
        <h2 className="section-title">Technical skills</h2>
        {skills.map((group) => (
          <p key={group.label}>
            <strong>{group.label}:</strong> {group.items.join(', ')}
          </p>
        ))}
      </section>
      <section>
        <h2 className="section-title">Education</h2>
        <div className="row between">
          <h3>
            {education.school}, {education.degree}
          </h3>
          <span className="muted">{education.years}</span>
        </div>
        <p>{education.detail}</p>
        <p>{education.teaching}</p>
      </section>
    </div>
  );
}
