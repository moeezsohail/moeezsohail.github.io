import type { MetadataRoute } from 'next';
import { appPath, navApps } from '@/lib/apps';
import { person } from '@/lib/content';
import { films, photos } from '@/lib/media';

export const dynamic = 'force-static';

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    '/',
    ...navApps.map((app) => appPath(app.id)),
    ...photos.map((photo) => appPath('photos', photo.id)),
    ...films.map((film) => appPath('films', film.id))
  ].map((path) => ({ url: new URL(path, person.links.site).href }));
}
