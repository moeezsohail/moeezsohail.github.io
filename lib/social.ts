// The preview image each shared page shows. They are JPEGs made at build time,
// because not every sharing service reads the site's WebP derivatives, and
// published under the site's own domain by app/social/[...path]/route.ts.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { films, largest, photos } from '@/lib/media';
import { projects } from '@/lib/projects';

export const SOCIAL_WIDTH = 1200;
export const SOCIAL_HEIGHT = 630;
/** Change when the rendering changes, so services fetch the image again. */
const RENDER_VERSION = 1;

export type SocialArt = {
  /** Path under /social/. */
  path: string[];
  /** Site paths or media URLs, drawn side by side. */
  sources: string[];
  alt: string;
};

// Media URLs already name their contents. A file in public/ keeps its name when
// it is replaced, so its bytes are what identify it.
const fingerprint = (source: string) =>
  source.startsWith('/')
    ? createHash('sha256')
        .update(readFileSync(join(process.cwd(), 'public', source)))
        .digest('hex')
    : source;

// Sharing services cache by address, so it changes whenever the artwork does.
const art = (
  collection: string,
  id: string,
  sources: string[],
  alt: string
): [string, SocialArt] => {
  const version = createHash('sha256')
    .update(JSON.stringify([RENDER_VERSION, sources.map(fingerprint)]))
    .digest('hex')
    .slice(0, 10);
  const path = [collection, `${id}-${version}.jpg`];
  return [`${collection}/${id}`, { path, sources, alt }];
};

const entries = new Map<string, SocialArt>([
  ...photos.map((photo) => {
    // 1600 wide is plenty for the preview and far smaller to fetch.
    const source = photo.sources.findLast((s) => s.width <= 1600);
    return art('photos', photo.id, [source?.src ?? largest(photo)], photo.alt);
  }),
  ...films.map((film) => art('films', film.id, [film.poster], film.alt)),
  ...projects.flatMap(({ slug, cover, shots }) => {
    const unique = new Map(
      [...(cover ? [cover] : []), ...shots].map((shot) => [shot.src, shot])
    );
    const shown = [...unique.values()].slice(0, 3);
    if (!shown.length) return [];
    return [
      art(
        'projects',
        slug,
        shown.map((shot) => shot.src),
        shown[0].alt
      )
    ];
  })
]);

export const allSocialArt = [...entries.values()];

/** Open Graph image for one item, or undefined to use the branded card. */
export function socialArt(
  collection: 'photos' | 'films' | 'projects',
  id: string
) {
  const found = entries.get(`${collection}/${id}`);
  return (
    found && {
      url: `/social/${found.path.join('/')}`,
      width: SOCIAL_WIDTH,
      height: SOCIAL_HEIGHT,
      type: 'image/jpeg',
      alt: found.alt
    }
  );
}
