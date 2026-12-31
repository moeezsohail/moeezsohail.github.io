// Turns a folder of local exports into web derivatives. Originals are read,
// never copied or uploaded. <source-dir>/media.json lists every file; see
// docs/media.md. Uploading lives in catalog.mjs.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  createReadStream,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
  writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { parseManifest } from '../../lib/media/validate.ts';
import { sanitizeCaptions } from './captions.mjs';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const IMAGE_WIDTHS = [800, 1600, 2400];
/** Longest edge of any published image: masters never leave the machine. */
const MAX_EDGE = 2400;
const MAX_BYTES = { webp: 5e6, mp4: 2e8, webm: 2e8, vtt: 2e5 };
const IMAGE_TYPES = /\.(jpe?g|png|webp|tiff?)$/i;
const VIDEO_TYPES = /\.(mp4|mov|webm)$/i;
const FIELDS = [
  'file',
  'id',
  'collection',
  'title',
  'alt',
  'caption',
  'placeholder',
  'category',
  'chapters',
  'speech',
  'captions',
  'captionsLanguage',
  'showcase',
  'posterAt'
];

export const sha256 = (data) => createHash('sha256').update(data).digest('hex');

/** The same hash for a file too large to read at once. */
export async function fileSha256(path) {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(path)) hash.update(chunk);
  return hash.digest('hex');
}

/** Resolves a listed file, refusing anything but a plain file in the source. */
function sourceFile(sourceDir, name) {
  if (typeof name !== 'string' || /[*?[\]]/.test(name)) {
    throw new Error(`${name}: list each file by name, without patterns`);
  }
  const path = resolve(sourceDir, name);
  if (!path.startsWith(sourceDir + sep)) {
    throw new Error(`${name}: outside the source folder`);
  }
  const stat = lstatSync(path, { throwIfNoEntry: false });
  if (!stat?.isFile() || realpathSync(path) !== path) {
    throw new Error(`${name}: not a regular file`);
  }
  return path;
}

async function imageDerivatives(path, id, emit) {
  // rotate() applies EXIF orientation; sharp then writes no metadata.
  const input = await sharp(path)
    .rotate()
    .toBuffer({ resolveWithObject: true });
  const { width } = input.info;
  const widths = [...new Set(IMAGE_WIDTHS.map((w) => Math.min(w, width)))];
  const sources = [];
  let largest;
  for (const target of widths) {
    const { data, info } = await sharp(input.data)
      .resize({
        width: target,
        height: MAX_EDGE,
        fit: 'inside',
        withoutEnlargement: true
      })
      .webp({ quality: 80 })
      .toBuffer({ resolveWithObject: true });
    const meta = await sharp(data).metadata();
    if (meta.exif || meta.xmp || meta.iptc) {
      throw new Error(`${id}: metadata survived processing`);
    }
    // Tall images can reach the edge cap at more than one target width.
    if (info.width === largest?.width) continue;
    largest = info;
    sources.push({
      src: emit(data, { id, variant: String(target), ext: 'webp' }),
      width: info.width
    });
  }
  // The published size, never the size of the original export.
  return { width: largest.width, height: largest.height, sources };
}

const ffmpeg = (args) =>
  execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args]);

const probe = (path) =>
  JSON.parse(
    execFileSync('ffprobe', [
      '-v',
      'error',
      '-show_format',
      '-show_streams',
      '-of',
      'json',
      path
    ])
  );

/** Throws if an output carries identifying tags or anything but picture and sound. */
function checkClean(path, id) {
  const info = probe(path);
  const tags = [info.format, ...info.streams]
    .flatMap((part) => Object.keys(part.tags ?? {}))
    .join(' ');
  if (/location|creation_time|make|model|gps|comment|artist/i.test(tags)) {
    throw new Error(`${id}: metadata survived processing`);
  }
  if (info.streams.some((s) => !['video', 'audio'].includes(s.codec_type))) {
    throw new Error(`${id}: unexpected stream in the output`);
  }
  return info;
}

/** The frame at `at` seconds, converted with the BT.709 matrix HD video uses. */
async function posterFrame(path, at, work, id) {
  const frame = join(work, `${id}.png`);
  ffmpeg([
    ...['-ss', String(at), '-i', path, '-frames:v', '1'],
    '-vf',
    "scale='min(1920,iw)':-2:flags=lanczos:in_color_matrix=bt709,format=rgb24",
    frame
  ]);
  return sharp(frame).webp({ quality: 82 }).toBuffer();
}

/** Phones first: browsers take the first source whose media query matches. */
const SHOWCASE = [
  { height: 720, crf: '23', peak: 5, media: '(max-width: 767px)' },
  { height: 1080, crf: '22', peak: 12 }
];

/**
 * H.264 only, for films where picture and sound quality matter. Frame rate is
 * left alone, and AAC audio is copied rather than encoded a second time.
 */
export async function showcaseDerivatives(path, id, emit, work, { posterAt }) {
  const audio = probe(path).streams.find((s) => s.codec_type === 'audio');
  const sources = [];
  let info;
  for (const { height, crf, peak, media } of SHOWCASE) {
    const out = join(work, `${id}-${height}.mp4`);
    ffmpeg([
      ...['-i', path, '-map', '0:v:0', '-map', '0:a:0?'],
      ...['-map_metadata', '-1', '-map_chapters', '-1', '-write_tmcd', '0'],
      '-vf',
      `scale=-2:'min(${height},ih)':flags=lanczos`,
      ...['-c:v', 'libx264', '-preset', 'slow', '-crf', crf],
      // Caps busy shots (water, foliage) so playback does not stall.
      ...['-maxrate', `${peak}M`, '-bufsize', `${peak * 2}M`],
      ...['-profile:v', 'high', '-pix_fmt', 'yuv420p'],
      ...(audio?.codec_name === 'aac'
        ? ['-c:a', 'copy']
        : ['-c:a', 'aac', '-b:a', '320k']),
      ...['-fflags', '+bitexact', '-movflags', '+faststart'],
      out
    ]);
    info = checkClean(out, id);
    sources.push({
      src: emit(readFileSync(out), { id, variant: `${height}p`, ext: 'mp4' }),
      type: 'video/mp4',
      ...(media && { media })
    });
  }
  const video = info.streams.find((s) => s.codec_type === 'video');
  const poster = await posterFrame(path, posterAt ?? 0, work, id);
  return {
    width: video.width,
    height: video.height,
    duration: Math.round(Number(info.format.duration) * 100) / 100,
    poster: emit(poster, { id, variant: 'poster', ext: 'webp' }),
    sources
  };
}

async function videoDerivatives(path, id, emit, work, item) {
  const transfer = probe(path).streams.find(
    (s) => s.codec_type === 'video'
  )?.color_transfer;
  if (transfer === 'smpte2084' || transfer === 'arib-std-b67') {
    throw new Error(`${id}: HDR footage is not supported; export in SDR`);
  }
  if (item.showcase) {
    return showcaseDerivatives(path, id, emit, work, item);
  }
  const clean = ['-map', '0:v:0', '-map', '0:a:0?', '-map_metadata', '-1'];
  const common = [
    '-i',
    path,
    ...clean,
    '-map_chapters',
    '-1',
    '-vf',
    "scale=-2:'min(720,ih)'",
    '-pix_fmt',
    'yuv420p',
    '-fflags',
    '+bitexact'
  ];
  const encodes = [
    [
      'webm',
      ['-c:v', 'libvpx-vp9', '-crf', '40', '-b:v', '0', '-c:a', 'libopus']
    ],
    [
      'mp4',
      [
        '-c:v',
        'libx264',
        '-crf',
        '28',
        '-c:a',
        'aac',
        '-movflags',
        '+faststart'
      ]
    ]
  ];
  const sources = [];
  let info;
  for (const [ext, codec] of encodes) {
    const out = join(work, `${id}.${ext}`);
    ffmpeg([...common, ...codec, out]);
    info = checkClean(out, id);
    sources.push({
      src: emit(readFileSync(out), { id, variant: '720p', ext }),
      type: `video/${ext}`
    });
  }
  const video = info.streams.find((s) => s.codec_type === 'video');
  // From the encoded copy, so the poster matches the first frame played.
  const poster = await posterFrame(
    join(work, `${id}.mp4`),
    item.posterAt ?? 0,
    work,
    id
  );
  return {
    width: video.width,
    height: video.height,
    duration: Math.round(Number(info.format.duration) * 100) / 100,
    poster: emit(poster, { id, variant: 'poster', ext: 'webp' }),
    sources
  };
}

const captionsEntry = (item, src) => {
  const srclang = item.captionsLanguage ?? 'en';
  const label = new Intl.DisplayNames(['en'], { type: 'language' }).of(srclang);
  return { src, srclang, label };
};

/** Validates the whole draft; nothing is encoded or written. */
export function readDraft(sourceDir) {
  const source = realpathSync(sourceDir);
  if (source === repo || source.startsWith(repo + sep)) {
    throw new Error('Keep source media outside the repository');
  }
  const draft = JSON.parse(readFileSync(join(source, 'media.json'), 'utf8'));

  // Check the whole draft before writing anything.
  const items = draft.items.map((item) => {
    const unknown = Object.keys(item).filter((key) => !FIELDS.includes(key));
    if (unknown.length) throw new Error(`${item.id}: unknown field ${unknown}`);
    const path = sourceFile(source, item.file);
    const kind = IMAGE_TYPES.test(path)
      ? 'image'
      : VIDEO_TYPES.test(path)
        ? 'video'
        : null;
    if (!kind) throw new Error(`${item.file}: unsupported format`);
    if (kind === 'video' && typeof item.speech !== 'boolean') {
      throw new Error(`${item.id}: say whether the film has speech`);
    }
    if (kind !== 'video' && (item.captions || item.speech !== undefined)) {
      throw new Error(`${item.id}: captions and speech are for films`);
    }
    const filmOnly = item.showcase !== undefined || item.posterAt !== undefined;
    if (kind !== 'video' && filmOnly) {
      throw new Error(`${item.id}: showcase and posterAt are for films`);
    }
    if (item.posterAt !== undefined && !(item.posterAt >= 0)) {
      throw new Error(`${item.id}: posterAt is a time in seconds`);
    }
    const track = item.captions
      ? sanitizeCaptions(
          readFileSync(sourceFile(source, item.captions), 'utf8'),
          item.captions
        )
      : null;
    return { ...item, path, kind, track };
  });
  const placeholderAsset = (item) =>
    item.kind === 'image'
      ? { width: 1, height: 1, sources: [{ src: '/media/x.webp', width: 1 }] }
      : {
          width: 1,
          height: 1,
          duration: 1e9,
          poster: '/media/x.webp',
          sources: [{ src: '/media/x.mp4', type: 'video/mp4' }],
          ...(item.track && { captions: captionsEntry(item, '/media/x.vtt') })
        };
  const describe = ({ chapters, ...item }) => {
    const rest = { ...item };
    for (const key of [
      'file',
      'path',
      'track',
      'captions',
      'captionsLanguage',
      'showcase',
      'posterAt'
    ]) {
      delete rest[key];
    }
    return {
      ...rest,
      ...(rest.kind === 'video' ? { chapters: chapters ?? [] } : {})
    };
  };
  // Stand-in paths let the schema run before anything is encoded.
  parseManifest({
    schemaVersion: 1,
    assets: items.map((item) => ({
      ...describe(item),
      placeholder: true,
      ...placeholderAsset(item)
    }))
  });
  for (const item of items) {
    if (typeof item.placeholder !== 'boolean') {
      throw new Error(`${item.id}: placeholder is required`);
    }
  }
  return { items, describe };
}

/**
 * Encodes every item. `emit(buffer, { id, variant, ext })` stores one file and
 * returns the path the manifest should use.
 */
export async function derive({ items, describe }, emit) {
  const work = mkdtempSync(join(tmpdir(), 'media-'));
  const checked = (buffer, part) => {
    if (buffer.length > MAX_BYTES[part.ext]) {
      throw new Error(`${part.id}: ${part.variant} is too large to publish`);
    }
    return emit(buffer, part);
  };
  try {
    const built = [];
    for (const item of items) {
      const encode =
        item.kind === 'image' ? imageDerivatives : videoDerivatives;
      const asset = {
        ...describe(item),
        ...(await encode(item.path, item.id, checked, work, item))
      };
      if (item.track) {
        const src = checked(Buffer.from(item.track), {
          id: item.id,
          variant: 'captions',
          ext: 'vtt'
        });
        asset.captions = captionsEntry(item, src);
      }
      built.push(asset);
    }
    return built;
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

const localFiles = (assets) =>
  assets
    .flatMap((asset) => [
      asset.poster,
      asset.captions?.src,
      ...(asset.sources ?? []).map((source) => source.src)
    ])
    .filter((path) => path?.startsWith('/media/'));

/**
 * Replaces or adds assets by id, validating before an atomic write. With
 * `prune`, placeholder files the site no longer lists are deleted, because the
 * repository check rejects unlisted media.
 */
export function writeManifest(manifestPath, built, removed = [], prune) {
  const previous = existsSync(manifestPath)
    ? JSON.parse(readFileSync(manifestPath, 'utf8')).assets
    : [];
  const ids = new Set([...built.map((asset) => asset.id), ...removed]);
  const manifest = parseManifest({
    schemaVersion: 1,
    assets: [...previous.filter((a) => !ids.has(a.id)), ...built]
  });
  mkdirSync(dirname(manifestPath), { recursive: true });
  const temporary = `${manifestPath}.tmp`;
  writeFileSync(temporary, `${JSON.stringify(manifest, null, 2)}\n`);
  renameSync(temporary, manifestPath);
  if (!prune) return [];

  const kept = new Set(localFiles(manifest.assets));
  const obsolete = localFiles(previous).filter((path) => !kept.has(path));
  for (const path of obsolete) {
    rmSync(join(dirname(manifestPath), '../../public', path), { force: true });
  }
  return obsolete;
}

export const defaultManifest = join(repo, 'content/media/manifest.json');

/** Writes files into the site itself: placeholders and local review only. */
export async function publish(sourceDir, options = {}) {
  const draft = readDraft(sourceDir);
  if (options.dryRun) return draft.items.map((item) => item.id);
  const real = draft.items.find((item) => !item.placeholder);
  if (real) {
    throw new Error(
      `${real.id}: only placeholders may be written into the site; use upload`
    );
  }
  const out = resolve(options.out ?? join(repo, 'public/media'));
  mkdirSync(out, { recursive: true });
  const built = await derive(draft, (buffer, { id, variant, ext }) => {
    const name = variant === '720p' ? id : `${id}-${variant}`;
    const file = `${name}-${sha256(buffer).slice(0, 10)}.${ext}`;
    if (!existsSync(join(out, file))) writeFileSync(join(out, file), buffer);
    return `/media/${file}`;
  });
  // Files inside the site are placeholders by definition of the schema.
  writeManifest(resolve(options.manifest ?? defaultManifest), built);
  return built.map((asset) => asset.id);
}
