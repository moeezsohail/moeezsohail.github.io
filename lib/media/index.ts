import data from '@/content/media/manifest.json';
import type { ImageAsset, VideoAsset } from './types';
import { parseManifest } from './validate';

const { assets } = parseManifest(data);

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
