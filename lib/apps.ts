import { films, photos } from './media';
import { findProject } from './projects';

export const apps = [
  { id: 'projects', label: 'Projects' },
  { id: 'about', label: 'About' },
  { id: 'resume', label: 'Résumé' },
  { id: 'photos', label: 'Photos' },
  { id: 'films', label: 'Films' }
] as const;

export type AppId = (typeof apps)[number]['id'];

/** The apps offered in navigation. Films stays hidden until there is one. */
export const navApps = apps.filter(
  (app) => app.id !== 'films' || films.length > 0
);
export type Route = {
  app: AppId;
  item?: string;
  /** The address used an item's former name. */
  moved?: boolean;
};

export const appPath = (app: AppId, item?: string) =>
  item ? `/${app}/${item}/` : `/${app}/`;

/** The app a URL points at; null for the desktop and for unknown URLs. */
export function parseRoute(pathname: string): Route | null {
  const [first, item, extra] = pathname.split('/').filter(Boolean);
  const app = apps.find((candidate) => candidate.id === first)?.id;
  if (!app || extra) return null;
  if (!item) return { app };
  if (app === 'projects') {
    const slug = findProject(item)?.slug;
    if (!slug) return null;
    return { app, item: slug, ...(slug !== item && { moved: true }) };
  }
  const ids =
    app === 'photos'
      ? photos.map((photo) => photo.id)
      : app === 'films'
        ? films.map((film) => film.id)
        : [];
  return ids.includes(item) ? { app, item } : null;
}
