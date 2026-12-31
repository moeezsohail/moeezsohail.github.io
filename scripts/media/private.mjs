// Restricted films: encoded locally, stored in a private bucket, registered in
// D1 and shared by link. Titles and source files stay outside the repository.
// See docs/private-sharing.md.
import { execFileSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import {
  createReadStream,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  openSync,
  readFileSync,
  readSync,
  closeSync,
  realpathSync,
  rmSync,
  statSync,
  writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { showcaseDerivatives } from './publish.mjs';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const config = (name) => join(repo, 'workers/watch', name);
export const WATCH_ORIGIN = 'https://watch.moeezsohail.com';
const LOCAL_ORIGIN = 'http://127.0.0.1:8788';
/** Inside R2's free 10 GB, which every bucket in the account shares. */
export const PRIVATE_BUDGET = 8e9;
/** Larger files are sent in parts: a single request is limited to 100 MB. */
const PART = 40 * 1024 * 1024;
const SLUG = /^(?=.{1,64}$)[a-z0-9]+(-[a-z0-9]+)*$/;
const VISIBILITY = ['unlisted', 'private'];

export async function fileSha256(path) {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(path)) hash.update(chunk);
  return hash.digest('hex');
}

export function readSpec(specPath) {
  const path = realpathSync(specPath);
  if (path.startsWith(repo + sep)) {
    throw new Error('Keep private film details outside the repository');
  }
  const spec = JSON.parse(readFileSync(path, 'utf8'));
  const fields = [
    'film',
    'title',
    'description',
    'edition',
    'file',
    'posterAt'
  ];
  const unknown = Object.keys(spec).filter((key) => !fields.includes(key));
  if (unknown.length) throw new Error(`Unknown field: ${unknown}`);
  if (!SLUG.test(spec.film ?? '') || !SLUG.test(spec.edition ?? '')) {
    throw new Error('film and edition must be lowercase slugs');
  }
  if (!spec.title?.trim()) throw new Error('title is required');
  const source = resolve(dirname(path), spec.file ?? '');
  if (!lstatSync(source, { throwIfNoEntry: false })?.isFile()) {
    throw new Error(`${spec.file}: not a regular file`);
  }
  return {
    ...spec,
    description: spec.description ?? '',
    source,
    id: `${spec.film}/${spec.edition}`,
    directory: join(
      dirname(path),
      '.private-out',
      `${spec.film}-${spec.edition}`
    )
  };
}

const ffprobe = (path) =>
  JSON.parse(
    execFileSync('ffprobe', [
      ...['-v', 'error', '-show_format', '-show_streams', '-of', 'json', path]
    ])
  );

/** A hash of one stream's compressed packets, or '' when there is none. */
const packets = (path, stream) =>
  execFileSync('ffmpeg', [
    ...['-v', 'error', '-i', path, '-map', stream, '-c', 'copy'],
    ...['-f', 'md5', '-']
  ]).toString();

/**
 * The original picture and sound in a web-friendly file: index first, no
 * timecode track or tags. Fails unless the streams are bit-for-bit the same.
 */
export function remux(source, out) {
  const audio = ffprobe(source).streams.some((s) => s.codec_type === 'audio');
  execFileSync('ffmpeg', [
    ...['-hide_banner', '-loglevel', 'error', '-y', '-i', source],
    ...['-map', '0:v:0', '-map', '0:a:0?', '-c', 'copy'],
    ...['-map_metadata', '-1', '-map_chapters', '-1', '-write_tmcd', '0'],
    ...['-fflags', '+bitexact', '-movflags', '+faststart', out]
  ]);
  for (const stream of ['0:v:0', ...(audio ? ['0:a:0'] : [])]) {
    if (packets(source, stream) !== packets(out, stream)) {
      throw new Error('The remuxed streams differ from the source');
    }
  }
}

/** Encodes into the spec's own folder for review. No network. */
export async function planPrivate(spec) {
  const video = ffprobe(spec.source).streams.find(
    (s) => s.codec_type === 'video'
  );
  if (video?.codec_name !== 'h264' || video.pix_fmt !== 'yuv420p') {
    throw new Error('Export as 8-bit H.264 so browsers can play the original');
  }
  if (['smpte2084', 'arib-std-b67'].includes(video.color_transfer)) {
    throw new Error('HDR footage is not supported; export in SDR');
  }
  rmSync(spec.directory, { recursive: true, force: true });
  mkdirSync(spec.directory, { recursive: true });

  const files = {};
  const work = mkdtempSync(join(tmpdir(), 'private-'));
  try {
    const built = await showcaseDerivatives(
      spec.source,
      spec.film,
      (buffer, { variant, ext }) => {
        const file = `${variant}.${ext}`;
        writeFileSync(join(spec.directory, file), buffer);
        files[variant] = file;
        return file;
      },
      work,
      spec
    );
    // A 4K choice only when the export is larger than the 1080p encode.
    if (video.height > built.height) {
      remux(spec.source, join(spec.directory, '4k.mp4'));
      files['4k'] = '4k.mp4';
    }
  } finally {
    rmSync(work, { recursive: true, force: true });
  }

  const variants = {};
  for (const [name, file] of Object.entries(files)) {
    const path = join(spec.directory, file);
    variants[name] = {
      file,
      size: statSync(path).size,
      sha256: await fileSha256(path)
    };
  }
  const plan = {
    id: spec.id,
    film: spec.film,
    title: spec.title,
    description: spec.description,
    sourceSha256: await fileSha256(spec.source),
    variants
  };
  writeFileSync(
    join(spec.directory, 'plan.json'),
    `${JSON.stringify(plan, null, 2)}\n`
  );
  return { ...plan, digest: digest(plan) };
}

const digest = (plan) =>
  createHash('sha256').update(JSON.stringify(plan)).digest('hex').slice(0, 16);

export async function loadPrivatePlan(spec) {
  const plan = JSON.parse(
    readFileSync(join(spec.directory, 'plan.json'), 'utf8')
  );
  for (const { file, sha256 } of Object.values(plan.variants)) {
    if ((await fileSha256(join(spec.directory, file))) !== sha256) {
      throw new Error(`${file}: changed since it was planned; run plan again`);
    }
  }
  return { ...plan, digest: digest(plan) };
}

async function put(bucket, key, path, type) {
  const size = statSync(path).size;
  const options = { httpMetadata: { contentType: type } };
  if (size <= PART) {
    await bucket.put(key, readFileSync(path), options);
  } else {
    const upload = await bucket.createMultipartUpload(key, options);
    const handle = openSync(path, 'r');
    try {
      const parts = [];
      for (let offset = 0; offset < size; offset += PART) {
        const chunk = Buffer.alloc(Math.min(PART, size - offset));
        readSync(handle, chunk, 0, chunk.length, offset);
        parts.push(await upload.uploadPart(parts.length + 1, chunk));
      }
      await upload.complete(parts);
    } catch (error) {
      await upload.abort();
      throw error;
    } finally {
      closeSync(handle);
    }
  }
  if ((await bucket.head(key))?.size !== size) {
    throw new Error('A stored file has the wrong size; nothing was registered');
  }
}

const all = async (db, sql, ...values) =>
  (
    await db
      .prepare(sql)
      .bind(...values)
      .all()
  ).results;
const run = (db, sql, ...values) =>
  db
    .prepare(sql)
    .bind(...values)
    .run();

async function edition(db, id) {
  const [found] = await all(db, 'SELECT * FROM editions WHERE id = ?1', id);
  return found;
}

const keysOf = (row) =>
  Object.values(JSON.parse(row.variants)).map((variant) => variant.key);

/** Source hashes of every restricted edition, to keep them off the public site. */
export const restrictedSources = async (db) =>
  (await all(db, 'SELECT source_sha256 FROM editions')).map(
    (row) => row.source_sha256
  );

/**
 * Uploads a plan and registers it as unlisted. Replacing an edition keeps its
 * links; its old files are deleted once the new ones are registered.
 */
export async function uploadPrivate(
  { db, bucket },
  spec,
  plan,
  { budget = PRIVATE_BUDGET } = {}
) {
  const previous = await edition(db, plan.id);
  const stored = (await all(db, 'SELECT variants FROM editions'))
    .flatMap((row) => Object.values(JSON.parse(row.variants)))
    .reduce((sum, variant) => sum + variant.size, 0);
  const adding = Object.values(plan.variants).reduce((s, v) => s + v.size, 0);
  if (stored + adding > budget) {
    throw new Error('That would pass the private storage budget');
  }

  // Random keys: they say nothing about the film.
  const folder = randomBytes(16).toString('hex');
  const variants = {};
  try {
    for (const [name, { file, size }] of Object.entries(plan.variants)) {
      const key = `r/${folder}/${file}`;
      variants[name] = { key, size };
      await put(
        bucket,
        key,
        join(spec.directory, file),
        file.endsWith('.mp4') ? 'video/mp4' : 'image/webp'
      );
    }
    const now = new Date().toISOString();
    await run(
      db,
      `INSERT INTO films (id, title, description, created_at)
       VALUES (?1, ?2, ?3, ?4)
       ON CONFLICT (id) DO UPDATE SET title = ?2, description = ?3`,
      plan.film,
      plan.title,
      plan.description,
      now
    );
    await run(
      db,
      `INSERT INTO editions
         (id, film_id, visibility, source_sha256, variants, created_at)
       VALUES (?1, ?2, 'unlisted', ?3, ?4, ?5)
       ON CONFLICT (id) DO UPDATE SET source_sha256 = ?3, variants = ?4`,
      plan.id,
      plan.film,
      plan.sourceSha256,
      JSON.stringify(variants),
      now
    );
  } catch (error) {
    for (const { key } of Object.values(variants)) await bucket.delete(key);
    throw error;
  }
  if (previous) for (const key of keysOf(previous)) await bucket.delete(key);
  return { replaced: Boolean(previous), bytes: adding };
}

export async function setVisibility({ db }, id, visibility) {
  if (!VISIBILITY.includes(visibility)) {
    throw new Error(
      'Visibility is unlisted or private. Public editions are published with `pnpm media upload`.'
    );
  }
  if (!(await edition(db, id))) throw new Error(`${id}: no such edition`);
  await run(
    db,
    'UPDATE editions SET visibility = ?2 WHERE id = ?1',
    id,
    visibility
  );
}

/** Permanently removes an edition, its links and its files. */
export async function deleteEdition({ db, bucket }, id) {
  const found = await edition(db, id);
  if (!found) throw new Error(`${id}: no such edition`);
  // Stops serving first, so a failed delete leaves nothing reachable.
  await setVisibility({ db }, id, 'private');
  for (const key of keysOf(found)) await bucket.delete(key);
  await run(db, 'DELETE FROM links WHERE edition_id = ?1', id);
  await run(db, 'DELETE FROM editions WHERE id = ?1', id);
  await run(
    db,
    `DELETE FROM films WHERE id = ?1
       AND NOT EXISTS (SELECT 1 FROM editions WHERE film_id = ?1)`,
    found.film_id
  );
}

/** `30d`, `12h` or an ISO date; undefined means the link never expires. */
export function expiry(value, now = Date.now()) {
  if (!value) return null;
  const relative = /^(\d+)([hd])$/.exec(value);
  const time = relative
    ? now + Number(relative[1]) * (relative[2] === 'h' ? 36e5 : 864e5)
    : Date.parse(value);
  if (!(time > now)) throw new Error('--expires is like 30d, 12h or a date');
  return new Date(time).toISOString();
}

/** The token is returned once; only its hash is kept. */
export async function createLink(
  { db, origin },
  editionId,
  { label = '', expires } = {}
) {
  const found = await edition(db, editionId);
  if (!found) throw new Error(`${editionId}: no such edition`);
  if (found.visibility !== 'unlisted') {
    throw new Error(`${editionId}: private editions cannot be shared`);
  }
  const token = randomBytes(32).toString('base64url');
  const id = randomBytes(4).toString('hex');
  await run(
    db,
    `INSERT INTO links
       (id, edition_id, token_sha256, label, expires_at, created_at)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6)`,
    id,
    editionId,
    createHash('sha256').update(token).digest('hex'),
    label,
    expiry(expires),
    new Date().toISOString()
  );
  return { id, url: `${origin}/${token}` };
}

export async function revokeLink({ db }, id) {
  const [found] = await all(db, 'SELECT id FROM links WHERE id = ?1', id);
  if (!found) throw new Error(`${id}: no such link`);
  await run(
    db,
    'UPDATE links SET revoked_at = ?2 WHERE id = ?1 AND revoked_at IS NULL',
    id,
    new Date().toISOString()
  );
}

export const listLinks = ({ db }) =>
  all(
    db,
    `SELECT id, edition_id, label, created_at, expires_at, revoked_at
       FROM links ORDER BY edition_id, created_at`
  );

export const listEditions = ({ db }) =>
  all(db, 'SELECT id, visibility, variants FROM editions ORDER BY id');

/** Opens the database and bucket for `local` or `production`. */
export async function openPrivate(env = 'production') {
  if (!['local', 'production'].includes(env)) {
    throw new Error('--env must be local or production');
  }
  const local = env === 'local';
  const { getPlatformProxy } = await import('wrangler');
  const proxy = await getPlatformProxy({
    configPath: config(local ? 'wrangler.local.jsonc' : 'wrangler.cli.jsonc'),
    persist: local ? { path: config('.wrangler/state/v3') } : false,
    remoteBindings: !local
  });
  return {
    db: proxy.env.DB,
    bucket: proxy.env.MEDIA,
    origin: local ? LOCAL_ORIGIN : WATCH_ORIGIN,
    close: () => proxy.dispose()
  };
}
