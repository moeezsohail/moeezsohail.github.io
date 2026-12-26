// What is in the bucket and what may be served. The published index lists every
// object ever uploaded, so nothing needs to be listed and nothing is orphaned.
import { derive, sha256 } from './publish.mjs';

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

export const storedBytes = (index) => {
  const objects = new Map();
  for (const asset of Object.values(index.assets)) {
    const all = { ...asset.objects, ...asset.retired };
    for (const [key, size] of Object.entries(all)) {
      objects.set(key, size);
    }
  }
  return [...objects.values()].reduce((sum, size) => sum + size, 0);
};

/**
 * Encodes a draft into memory and describes exactly what would be uploaded.
 * The digest covers the source files and everything written about them, so
 * approving it approves that content and nothing else.
 */
export async function plan(draft, sourceHash) {
  const files = new Map();
  const assets = await derive(draft, (buffer, { id, variant, ext }) => {
    const key = `v1/${id}/${sha256(buffer).slice(0, 16)}/${variant}.${ext}`;
    files.set(key, { key, id, body: buffer, type: TYPES[ext] });
    return key;
  });
  return { assets, files: [...files.values()], digest: sourceHash };
}

export async function upload(store, { assets, files }, options = {}) {
  const sizes = (id) =>
    Object.fromEntries(
      files.filter((f) => f.id === id).map((f) => [f.key, f.body.length])
    );

  const before = (await readIndex(store)).index;
  const after = structuredClone(before);
  for (const asset of assets) {
    after.assets[asset.id] = { objects: { ...sizes(asset.id) } };
    Object.assign(
      after.assets[asset.id].objects,
      before.assets[asset.id]?.objects
    );
  }
  const total = storedBytes(after);
  if (total > (options.budget ?? STORAGE_BUDGET)) {
    throw new Error(
      `Storage would reach ${(total / 1e9).toFixed(2)} GB, over the budget`
    );
  }

  // 1. Record every key first, so a failed run leaves nothing untracked.
  await updateIndex(store, (index) => {
    for (const asset of assets) {
      const entry = (index.assets[asset.id] ??= {
        published: false,
        objects: {}
      });
      // Uploading a hidden asset must not bring back what was withdrawn.
      if (!entry.published) {
        entry.retired = { ...entry.retired, ...entry.objects };
        entry.objects = {};
      }
      Object.assign(entry.objects, sizes(asset.id));
      for (const key of Object.keys(entry.objects)) delete entry.retired?.[key];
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
    for (const asset of assets) index.assets[asset.id].published = true;
  });
  return { uploaded, skipped: files.length - uploaded };
}

/**
 * Hides an asset. With `remove`, also deletes its objects for good. Hiding
 * comes first either way, so a failed delete leaves nothing being served.
 */
export async function unpublish(store, id, { remove = false } = {}) {
  if (!(id in (await readIndex(store)).index.assets)) {
    throw new Error(`${id}: not found in this environment`);
  }
  const index = await updateIndex(store, (current) => {
    current.assets[id].published = false;
  });
  if (!remove) return { deleted: 0 };

  const { objects, retired } = index.assets[id];
  const keys = Object.keys({ ...objects, ...retired });
  for (const key of keys) await store.delete(key);
  await updateIndex(store, (current) => {
    delete current.assets[id];
  });
  return { deleted: keys.length };
}

/** Checks that the public host serves every bucket key the site refers to. */
export async function verifyLive(manifest, base, send = fetch) {
  const keys = manifest.assets
    .flatMap((asset) => [
      asset.poster,
      asset.captions?.src,
      ...asset.sources.map((source) => source.src)
    ])
    .filter((path) => path?.startsWith('v1/'));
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
