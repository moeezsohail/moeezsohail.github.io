'use client';

import Link from 'next/link';
import { appPath } from '@/lib/apps';
import { films } from '@/lib/media';
import { FilmPlayer } from '../media/film-player';

export function FilmsApp({
  selected,
  active,
  cue
}: {
  selected?: string;
  active: boolean;
  cue?: { film: string; time: number };
}) {
  const film = films.find((entry) => entry.id === selected) ?? films[0];
  if (!film) return <p className="pad">No films yet.</p>;

  return (
    <div className="films">
      <FilmPlayer
        key={film.id}
        film={film}
        active={active}
        cue={cue?.film === film.id ? cue : undefined}
      />
      <div className="film-info">
        <div className="film-heading">
          <h2 className="title">{film.title}</h2>
          <p>{film.caption}</p>
        </div>
        {films.length > 1 && (
          <ul className="row" aria-label="Films">
            {films.map((entry) => (
              <li key={entry.id}>
                <Link
                  href={appPath('films', entry.id)}
                  className="player-button"
                  aria-current={entry.id === film.id ? 'true' : undefined}
                  scroll={false}
                >
                  {entry.title}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
