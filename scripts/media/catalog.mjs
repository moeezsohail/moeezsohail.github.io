// What is in the bucket and what may be served. The published index lists every
// object ever uploaded, so nothing needs to be listed and nothing is orphaned.
import {
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync
} from 'node:fs';
import { randomUUID } from 'node:crypto';
import { dirname, join } from 'node:path';
import { parseManifest } from '../../lib/media/validate.ts';
import { derive, sha256 } from './publish.mjs';
import { fileSha256 } from './private.mjs';

export const INDEX_KEY = '_index/published.json';
/** Stop before leaving R2's 10 GB free storage. */
export const STORAGE_BUDGET = 9e9;
const TYPES = {
  webp: 'image/webp',
  mp4: 'video/mp4',
  webm: 'video/webm',
  vtt: 'text/vtt; charset=utf-8'
};

export async function readIndex(store) {
  const found = await store.read(INDEX_KEY);
  return {
    index: found ? JSON.parse(found.text) : { schemaVersion: 1, assets: {} },
    etag: found?.etag
  };
}

/** Read, change and write back, retrying if someone else wrote meanwhile. */
async function updateIndex(store, change) {
  for (let attempt = 0; attempt < 4; attempt++) {
    const { index, etag } = await readIndex(store);
    change(index);
    const written = await store.put(INDEX_KEY, JSON.stringify(index), {
      type: 'application/json',
      etag,
      create: !etag
    });
    if (written) return index;
  }
  throw new Error('The published index kept changing; try again');
}

const entryOf = (index, id) =>
  Object.hasOwn(index.assets, id)
    ? index.assets[id]
    : { published: false, objects: {} };

export const storedBytes = (index) => {
  const objects = new Map();
  for (const asset of Object.values(index.assets)) {
    const all = { ...asset.objects, ...asset.pending, ...asset.retired };
    for (const [key, size] of Object.entries(all)) {
      objects.set(key, size);
    }
  }
  return [...objects.values()].reduce((sum, size) => sum + size, 0);
};

const pathsOf = (asset) =>
  [
    asset.poster,
    asset.captions?.src,
    ...asset.sources.map((source) => source.src)
  ].filter(Boolean);

/** Covers every published byte (keys are content hashes) and every detail. */
export const digestOf = (assets) => sha256(JSON.stringify(assets)).slice(0, 16);

/**
 * Encodes a draft and writes exactly what would be uploaded into `directory`
 * for a person to look through.
 */
export async function plan(draft, directory) {
  const files = new Map();
  const assets = await derive(draft, (buffer, { id, variant, ext }) => {
    const key = `v1/${id}/${sha256(buffer).slice(0, 16)}/${variant}.${ext}`;
    files.set(key, buffer);
    return key;
  });
  rmSync(directory, { recursive: true, force: true });
  for (const [key, body] of files) {
    mkdirSync(dirname(join(directory, key)), { recursive: true });
    writeFileSync(join(directory, key), body);
  }
  // Source hashes let `upload` refuse a restricted film.
  const sources = await Promise.all(
    draft.items.map((item) => fileSha256(item.path))
  );
  writeFileSync(
    join(directory, 'plan.json'),
    `${JSON.stringify({ assets, sources }, null, 2)}\n`
  );
  return loadPlan(directory);
}

/**
 * Reads a reviewed plan back. Nothing is encoded again, and a file that was
 * changed since `plan` wrote it no longer matches its key.
 */
export function loadPlan(directory) {
  const path = join(directory, 'plan.json');
  if (!existsSync(path)) throw new Error('Nothing is planned; run plan first');
  const { assets, sources = [] } = JSON.parse(readFileSync(path, 'utf8'));
  parseManifest({ schemaVersion: 1, assets });
  const files = new Map();
  for (const asset of assets) {
    for (const key of pathsOf(asset)) {
      if (!key.startsWith('v1/')) throw new Error(`${key}: not a bucket key`);
      const body = readFileSync(join(directory, key));
      const [, , hash, name] = key.split('/');
      if (sha256(body).slice(0, 16) !== hash) {
        throw new Error(`${key}: changed since it was planned; run plan again`);
      }
      const type = TYPES[name.split('.').pop()];
      files.set(key, { key, id: asset.id, body, type });
    }
  }
  const digest = digestOf(assets);
  return { assets, sources, files: [...files.values()], digest };
}

export async function upload(store, { assets, files }, options = {}) {
  const sizes = (id) =>
    Object.fromEntries(
      files.filter((f) => f.id === id).map((f) => [f.key, f.body.length])
    );

  // Marks this run; unpublishing clears it, which cancels the publication.
  const run = randomUUID();

  // 1. Record every key first, so a failed run leaves nothing untracked. New
  // keys wait in `pending`, which is never served.
  await updateIndex(store, (index) => {
    for (const asset of assets) {
      const entry = (index.assets[asset.id] = entryOf(index, asset.id));
      // A delete in progress would take the files this run means to reuse.
      if (entry.deleting) {
        throw new Error(
          `${asset.id}: being deleted; finish with unpublish --delete first`
        );
      }
      // Uploading a hidden asset must not bring back what was withdrawn.
      if (!entry.published) {
        entry.retired = { ...entry.retired, ...entry.objects };
        entry.objects = {};
      }
      entry.upload = run;
      for (const [key, size] of Object.entries(sizes(asset.id))) {
        delete entry.retired?.[key];
        if (!(key in entry.objects)) (entry.pending ??= {})[key] = size;
      }
    }
    // Checked here, so a retry after someone else's write counts theirs too.
    const total = storedBytes(index);
    if (total > (options.budget ?? STORAGE_BUDGET)) {
      throw new Error(
        `Storage would reach ${(total / 1e9).toFixed(2)} GB, over the budget`
      );
    }
  });

  // 2. Upload. Keys are content hashes, and existing ones are never replaced.
  let uploaded = 0;
  for (const file of files) {
    let found = await store.head(file.key);
    if (!found) {
      await store.put(file.key, file.body, { type: file.type, create: true });
      uploaded++;
      found = await store.head(file.key);
    }
    if (found?.size !== file.body.length) {
      throw new Error(`${file.key}: stored size does not match; not published`);
    }
  }

  // 3. Only now may the Worker serve them.
  await updateIndex(store, (index) => {
    for (const asset of assets) {
      const entry = entryOf(index, asset.id);
      if (entry.upload !== run) {
        throw new Error(
          `${asset.id}: unpublished during the upload; nothing was published`
        );
      }
      const keys = Object.entries(sizes(asset.id));
      for (const [key, size] of keys) {
        entry.objects[key] = size;
        delete entry.pending?.[key];
      }
      delete entry.upload;
      entry.published = true;
    }
  });
  return { uploaded, skipped: files.length - uploaded };
}

/**
 * Hides an asset. With `remove`, also deletes its objects for good. Hiding
 * comes first either way, so a failed delete leaves nothing being served.
 *
 * Keys of an upload that never finished may still be written by it, so they
 * stay recorded after deletion until the delete is run again.
 */
export async function unpublish(store, id, { remove = false } = {}) {
  if (!Object.hasOwn((await readIndex(store)).index.assets, id)) {
    throw new Error(`${id}: not found in this environment`);
  }
  const index = await updateIndex(store, (current) => {
    current.assets[id].published = false;
    delete current.assets[id].upload;
    if (remove) current.assets[id].deleting = true;
  });
  if (!remove) return { deleted: 0, unfinished: 0 };

  const { objects, retired, pending = {} } = index.assets[id];
  const keys = Object.keys({ ...objects, ...retired, ...pending });
  for (const key of keys) await store.delete(key);
  await updateIndex(store, (current) => {
    const entry = current.assets[id];
    if (!entry) return;
    for (const key of keys) {
      delete entry.objects[key];
      delete entry.retired?.[key];
      delete entry.pending?.[key];
    }
    delete entry.deleting;
    entry.retired = { ...entry.retired, ...pending };
    const left = { ...entry.objects, ...entry.retired, ...entry.pending };
    if (!Object.keys(left).length) delete current.assets[id];
  });
  return { deleted: keys.length, unfinished: Object.keys(pending).length };
}

/** Checks that the public host serves every bucket key the site refers to. */
export async function verifyLive(manifest, base, send = fetch) {
  const keys = manifest.assets
    .flatMap(pathsOf)
    .filter((path) => path.startsWith('v1/'));
  if (keys.length && !base) {
    throw new Error('The manifest uses the media host; its base URL is needed');
  }
  const missing = [];
  for (const key of keys) {
    let response = await send(`${base}/${key}`, { method: 'HEAD' });
    for (let retry = 0; response.status === 429 && retry < 3; retry++) {
      await new Promise((done) => setTimeout(done, 20_000));
      response = await send(`${base}/${key}`, { method: 'HEAD' });
    }
    if (response.status !== 200) missing.push(`${key} (${response.status})`);
  }
  return { checked: keys.length, missing };
}
