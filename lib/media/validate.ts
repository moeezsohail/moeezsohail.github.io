// Shared by the publishing CLI (run directly by Node) and the site build.
import type { Manifest } from './types.ts';

const ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const PATH = /^\/media\/[a-z0-9-]+\.(webp|webm|mp4)$/;

const COMMON = ['id', 'kind', 'collection', 'title', 'alt', 'caption'];
const KEYS = {
  image: [...COMMON, 'placeholder', 'category', 'width', 'height', 'sources'],
  video: [
    ...COMMON,
    'placeholder',
    'duration',
    'width',
    'height',
    'poster',
    'sources',
    'chapters'
  ]
};

/** Returns the manifest if valid, otherwise throws listing every problem. */
export function parseManifest(input: unknown): Manifest {
  const problems: string[] = [];
  const manifest = input as Manifest;
  if (manifest?.schemaVersion !== 1 || !Array.isArray(manifest.assets)) {
    throw new Error('Manifest must have schemaVersion 1 and an assets array');
  }

  const seen = new Set<string>();
  for (const asset of manifest.assets) {
    const fail = (message: string) =>
      problems.push(`${asset.id ?? '?'}: ${message}`);

    if (asset.kind !== 'image' && asset.kind !== 'video') {
      fail('kind must be image or video');
      continue;
    }
    for (const key of Object.keys(asset)) {
      if (!KEYS[asset.kind].includes(key)) fail(`unknown field ${key}`);
    }
    if (!ID.test(asset.id)) fail('id must be a lowercase slug');
    if (seen.has(asset.id)) fail('duplicate id');
    seen.add(asset.id);
    for (const key of ['title', 'alt', 'caption'] as const) {
      if (!asset[key]?.trim()) fail(`${key} is required`);
    }
    if (typeof asset.placeholder !== 'boolean') fail('placeholder is required');
    if (!(asset.width > 0 && asset.height > 0)) fail('dimensions required');

    const paths = asset.sources?.map((source) => source.src) ?? [];
    if (!paths.length) fail('at least one source is required');
    if (asset.kind === 'video') {
      paths.push(asset.poster);
      if (!(asset.duration > 0)) fail('duration is required');
      for (const chapter of asset.chapters ?? []) {
        if (!chapter.title || !(chapter.start >= 0)) fail('invalid chapter');
        if (chapter.start >= asset.duration) fail('chapter after the end');
      }
    }
    for (const path of paths) {
      if (!PATH.test(path)) fail(`invalid media path ${path}`);
    }
  }

  if (problems.length) throw new Error(problems.join('\n'));
  return manifest;
}
