'use client';

import { education, experience, person, skills } from '@/lib/content';

export function ResumeApp() {
  return (
    <div className="pad stack reading resume">
      <div className="row between">
        <div>
          <div className="row">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/brand/ms-editorial-mark-light.svg"
              alt=""
              width={22}
              height={22}
            />
            <h2 className="title">{person.name}</h2>
          </div>
          <p>
            {person.location} ·{' '}
            <a href={`mailto:${person.email}`}>{person.email}</a>
          </p>
        </div>
        <button
          type="button"
          className="button no-print"
          onClick={() => window.print()}
        >
          Print or save as PDF
        </button>
      </div>
      <section>
        <h2 className="section-title">Experience</h2>
        {experience.map((job) => (
          <article className="job" key={job.role + job.company}>
            <div className="row between">
              <h3>{job.role}</h3>
              <span className="muted">{job.range}</span>
            </div>
            <p className="job-company">
              {job.company} · {job.location}
            </p>
            <ul className="bullets">
              {job.highlights.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </article>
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
      </section>
      <section>
        <h2 className="section-title">Skills</h2>
        {skills.groups.map((group) => (
          <p key={group.label}>
            <strong>{group.label}:</strong> {group.items.join(', ')}
          </p>
        ))}
      </section>
    </div>
  );
}
