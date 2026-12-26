'use client';

import Link from 'next/link';
import { useState } from 'react';
import { appPath } from '@/lib/apps';
import { about, person } from '@/lib/content';

export function AboutApp() {
  const [status, setStatus] = useState('');
  const copy = () =>
    navigator.clipboard?.writeText(person.email).then(
      () => setStatus('Email address copied'),
      () => setStatus('Could not copy the address')
    );

  return (
    <div className="pad stack reading">
      <div className="row">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          className="portrait"
          src="/profile_pic.jpeg"
          width={76}
          height={76}
          alt={`Portrait of ${person.name}`}
        />
        <div>
          <h2 className="title">{person.name}</h2>
          <p>{person.title}</p>
          <p className="muted">{person.location}</p>
        </div>
      </div>
      <p className="about-lead">{about.lead}</p>
      {about.paragraphs.map((paragraph) => (
        <p key={paragraph}>{paragraph}</p>
      ))}
      <section>
        <h2 className="section-title">What I care about</h2>
        <ul className="bullets">
          {about.principles.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </section>
      <section className="stack">
        <h2 className="section-title">AI-native engineering</h2>
        {about.ai.map((paragraph) => (
          <p key={paragraph}>{paragraph}</p>
        ))}
      </section>
      <section className="stack">
        <h2 className="section-title">Outside software</h2>
        <p>{about.outside}</p>
        <div className="row">
          <Link className="button" href={appPath('projects')} scroll={false}>
            See my projects
          </Link>
          <Link className="button" href={appPath('photos')} scroll={false}>
            See my photos
          </Link>
        </div>
      </section>
      <div className="row">
        <button type="button" className="button button-primary" onClick={copy}>
          Copy email
        </button>
        <a className="button" href={`mailto:${person.email}`}>
          {person.email}
        </a>
        <a
          className="button"
          href={person.links.github}
          target="_blank"
          rel="noopener noreferrer"
        >
          GitHub
        </a>
        <a
          className="button"
          href={person.links.linkedin}
          target="_blank"
          rel="noopener noreferrer"
        >
          LinkedIn
        </a>
      </div>
      <p role="status" className="status muted">
        {status}
      </p>
    </div>
  );
}
