// Turns a folder of local exports into web derivatives and a manifest.
// Nothing is uploaded. Originals are read, never copied.
//
//   pnpm media:publish <source-dir> [--dry-run] [--out dir] [--manifest file]
//
// <source-dir>/media.json lists every file to publish; see docs/media.md.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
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
import { parseArgs } from 'node:util';
import sharp from 'sharp';
import { parseManifest } from '../../lib/media/validate.ts';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const IMAGE_WIDTHS = [800, 1600, 2400];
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
  'chapters'
];

const hash = (buffer) =>
  createHash('sha256').update(buffer).digest('hex').slice(0, 10);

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
  const { width, height } = input.info;
  const widths = [...new Set(IMAGE_WIDTHS.map((w) => Math.min(w, width)))];
  const sources = [];
  for (const target of widths) {
    const output = await sharp(input.data)
      .resize({ width: target })
      .webp({ quality: 80 })
      .toBuffer();
    const meta = await sharp(output).metadata();
    if (meta.exif || meta.xmp || meta.iptc) {
      throw new Error(`${id}: metadata survived processing`);
    }
    sources.push({
      src: emit(output, `${id}-${target}`, 'webp'),
      width: target
    });
  }
  return { width, height, sources };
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

async function videoDerivatives(path, id, emit, work) {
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
    info = probe(out);
    const tags = Object.keys(info.format.tags ?? {}).join(' ');
    if (/location|creation_time|make|model/i.test(tags)) {
      throw new Error(`${id}: metadata survived processing`);
    }
    sources.push({
      src: emit(readFileSync(out), id, ext),
      type: `video/${ext}`
    });
  }
  const video = info.streams.find((s) => s.codec_type === 'video');
  const frame = join(work, `${id}.png`);
  ffmpeg(['-i', join(work, `${id}.mp4`), '-frames:v', '1', frame]);
  const poster = await sharp(frame).webp({ quality: 78 }).toBuffer();
  return {
    width: video.width,
    height: video.height,
    duration: Math.round(Number(info.format.duration) * 100) / 100,
    poster: emit(poster, `${id}-poster`, 'webp'),
    sources
  };
}

export async function publish(sourceDir, options = {}) {
  const source = realpathSync(sourceDir);
  if (source === repo || source.startsWith(repo + sep)) {
    throw new Error('Keep source media outside the repository');
  }
  const out = resolve(options.out ?? join(repo, 'public/media'));
  const manifestPath = resolve(
    options.manifest ?? join(repo, 'content/media/manifest.json')
  );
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
    return { ...item, path, kind };
  });
  const placeholderAsset = (item) =>
    item.kind === 'image'
      ? { width: 1, height: 1, sources: [{ src: '/media/x.webp', width: 1 }] }
      : {
          width: 1,
          height: 1,
          duration: 1e9,
          poster: '/media/x.webp',
          sources: [{ src: '/media/x.mp4', type: 'video/mp4' }]
        };
  const describe = ({ chapters, ...item }) => {
    const rest = { ...item };
    delete rest.file;
    delete rest.path;
    return {
      ...rest,
      ...(rest.kind === 'video' ? { chapters: chapters ?? [] } : {})
    };
  };
  parseManifest({
    schemaVersion: 1,
    assets: items.map((item) => ({
      ...describe(item),
      ...placeholderAsset(item)
    }))
  });
  if (options.dryRun) return items.map((item) => item.id);

  const work = mkdtempSync(join(tmpdir(), 'media-'));
  try {
    mkdirSync(out, { recursive: true });
    const emit = (buffer, name, ext) => {
      const file = `${name}-${hash(buffer)}.${ext}`;
      if (!existsSync(join(out, file))) writeFileSync(join(out, file), buffer);
      return `/media/${file}`;
    };
    const built = [];
    for (const item of items) {
      const derive =
        item.kind === 'image' ? imageDerivatives : videoDerivatives;
      built.push({
        ...describe(item),
        ...(await derive(item.path, item.id, emit, work))
      });
    }

    const previous = existsSync(manifestPath)
      ? JSON.parse(readFileSync(manifestPath, 'utf8')).assets
      : [];
    const ids = new Set(built.map((asset) => asset.id));
    const manifest = parseManifest({
      schemaVersion: 1,
      assets: [...previous.filter((a) => !ids.has(a.id)), ...built]
    });
    mkdirSync(dirname(manifestPath), { recursive: true });
    const temporary = `${manifestPath}.tmp`;
    writeFileSync(temporary, `${JSON.stringify(manifest, null, 2)}\n`);
    renameSync(temporary, manifestPath);
    return built.map((asset) => asset.id);
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      'dry-run': { type: 'boolean' },
      out: { type: 'string' },
      manifest: { type: 'string' }
    }
  });
  if (positionals.length !== 1) {
    console.error('Usage: pnpm media:publish <source-dir> [--dry-run]');
    process.exit(1);
  }
  const ids = await publish(positionals[0], {
    ...values,
    dryRun: values['dry-run']
  });
  console.log(
    `${values['dry-run'] ? 'Would publish' : 'Published'}: ${ids.join(', ')}`
  );
}
