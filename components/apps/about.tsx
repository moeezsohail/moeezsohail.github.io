'use client';

import { useState } from 'react';
import { about, intro, person } from '@/lib/content';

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
          <p>{intro.roleLine}</p>
          <p className="muted">{person.location}</p>
        </div>
      </div>
      {about.paragraphs.map((paragraph) => (
        <p key={paragraph}>{paragraph}</p>
      ))}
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
