import Link from 'next/link';
import { appPath, navApps } from '@/lib/apps';
import { intro, person } from '@/lib/content';
import { films, photos } from '@/lib/media';
import { projects } from '@/lib/projects';
import { Picture } from '../media/picture';

/** Identity first, then the work, the résumé, the person and the creative side. */
export function Home() {
  const hasFilms = navApps.some((app) => app.id === 'films');
  return (
    <>
      <div className="home">
        <div className="intro">
          <p className="intro-name">{person.name}</p>
          <h1>
            {intro.headline.split('. ').map((part, index, all) => (
              <span key={part}>
                {part}
                {index < all.length - 1 && '. '}
              </span>
            ))}
          </h1>
          <p>{intro.copy}</p>
          <div className="row">
            <Link className="intro-link primary" href={appPath('projects')}>
              Explore Projects
            </Link>
            <Link className="intro-link" href={appPath('resume')}>
              View Résumé
            </Link>
          </div>
          <p className="intro-creative">
            Also behind the camera:
            <Link href={appPath('photos')}>Photos</Link>
            {hasFilms && <Link href={appPath('films')}>Films</Link>}
          </p>
        </div>
        <section className="home-work" aria-labelledby="home-work-title">
          <h2 id="home-work-title">Selected engineering projects</h2>
          <ul>
            {projects
              .filter((project) => project.tier !== 'Experiment')
              .map((project) => (
                <li key={project.slug}>
                  <Link href={appPath('projects', project.slug)}>
                    <span className="home-work-name">{project.name}</span>
                    <span className="home-work-status">{project.status}</span>
                    <span className="home-work-line">{project.tagline}</span>
                  </Link>
                </li>
              ))}
          </ul>
          <p className="home-more">
            <Link href={appPath('resume')}>Résumé</Link>
            <Link href={appPath('about')}>About me</Link>
          </p>
        </section>
      </div>
      <div className="home-feed">
        {films[0] && (
          <>
            <h2>Film</h2>
            <Link href={appPath('films', films[0].id)}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={films[0].poster}
                alt=""
                width={films[0].width}
                height={films[0].height}
                loading="lazy"
              />
              <span>
                {films[0].title}
                {films[0].placeholder && ' (placeholder)'}
              </span>
            </Link>
          </>
        )}
        <h2>Recent photos</h2>
        {photos.slice(0, 2).map((photo) => (
          <Link key={photo.id} href={appPath('photos', photo.id)}>
            <Picture image={photo} sizes="100vw" />
            <span>
              {photo.title}
              {photo.placeholder && ' (placeholder)'}
            </span>
          </Link>
        ))}
      </div>
    </>
  );
}
