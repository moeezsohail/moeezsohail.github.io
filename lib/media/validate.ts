// Shared by the publishing CLI (run directly by Node) and the site build.
import type { Manifest } from './types.ts';

const ID = /^(?=.{1,64}$)[a-z0-9]+(-[a-z0-9]+)*$/;
// Placeholders may live in the repository; anything else is a bucket key.
const LOCAL = /^\/media\/[a-z0-9-]+\.(webp|webm|mp4|vtt)$/;
const KEY = /^v1\/([a-z0-9-]+)\/[a-f0-9]{16}\/[a-z0-9-]+\.(webp|webm|mp4|vtt)$/;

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
    'chapters',
    'speech',
    'captions'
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
      if (typeof asset.speech !== 'boolean') fail('speech must be declared');
      if (asset.speech && !asset.captions) {
        fail('films with speech need captions');
      }
      if (asset.captions) {
        const { src, srclang, label } = asset.captions;
        if (!src?.endsWith('.vtt')) fail('captions must be a .vtt file');
        if (!/^[a-z]{2,3}(-[A-Z]{2})?$/.test(srclang ?? '')) {
          fail('captions need a language code');
        }
        if (!label?.trim()) fail('captions need a label');
        paths.push(src);
      }
      for (const chapter of asset.chapters ?? []) {
        if (!chapter.title || !(chapter.start >= 0)) fail('invalid chapter');
        if (chapter.start >= asset.duration) fail('chapter after the end');
      }
    }
    for (const path of paths) {
      const key = KEY.exec(path);
      if (key) {
        if (key[1] !== asset.id) fail(`key belongs to another asset: ${path}`);
      } else if (!LOCAL.test(path)) {
        fail(`invalid media path ${path}`);
      } else if (!asset.placeholder) {
        fail(`only placeholders may be stored in the repository: ${path}`);
      }
    }
  }

  if (problems.length) throw new Error(problems.join('\n'));
  return manifest;
}
