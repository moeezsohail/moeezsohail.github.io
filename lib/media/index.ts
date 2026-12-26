import data from '@/content/media/manifest.json';
import { resolveAssets } from './resolve';
import type { ImageAsset, VideoAsset } from './types';
import { parseManifest } from './validate';

const assets = resolveAssets(
  parseManifest(data).assets,
  process.env.NEXT_PUBLIC_MEDIA_BASE_URL
);

export const hasPlaceholders = assets.some((asset) => asset.placeholder);

const images = (collection: ImageAsset['collection']) =>
  assets.filter(
    (asset): asset is ImageAsset =>
      asset.kind === 'image' && asset.collection === collection
  );

export const photos = images('photos');
export const wallpapers = images('wallpapers');
export const projectImages = images('projects');
export const films = assets.filter(
  (asset): asset is VideoAsset => asset.kind === 'video'
);

export const srcSet = (image: ImageAsset) =>
  image.sources.map((s) => `${s.src} ${s.width}w`).join(', ');
export const largest = (image: ImageAsset) =>
  image.sources[image.sources.length - 1].src;

/**
 * Params for a route with one page per item. Static export needs at least one,
 * so an empty collection gets a single page that reports not found.
 */
export const itemParams = (items: { id: string }[]) =>
  items.length ? items.map(({ id }) => ({ slug: id })) : [{ slug: 'none' }];
