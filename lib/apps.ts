import { films, photos } from './media';

export const apps = [
  { id: 'photos', label: 'Photos' },
  { id: 'films', label: 'Films' },
  { id: 'projects', label: 'Projects' },
  { id: 'about', label: 'About' },
  { id: 'resume', label: 'Résumé' }
] as const;

export type AppId = (typeof apps)[number]['id'];

/** The apps offered in navigation. Films stays hidden until there is one. */
export const navApps = apps.filter(
  (app) => app.id !== 'films' || films.length > 0
);
export type Route = { app: AppId; item?: string };

export const appPath = (app: AppId, item?: string) =>
  item ? `/${app}/${item}/` : `/${app}/`;

/** The app a URL points at; null for the desktop and for unknown URLs. */
export function parseRoute(pathname: string): Route | null {
  const [first, item, extra] = pathname.split('/').filter(Boolean);
  const app = apps.find((candidate) => candidate.id === first)?.id;
  if (!app || extra) return null;
  if (!item) return { app };
  const items = app === 'photos' ? photos : app === 'films' ? films : [];
  return items.some((asset) => asset.id === item) ? { app, item } : null;
}
