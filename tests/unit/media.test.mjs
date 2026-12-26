import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import {
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import sharp from 'sharp';
import { parseManifest } from '../../lib/media/validate.ts';
import { publish } from '../../scripts/media/publish.mjs';

const root = mkdtempSync(join(tmpdir(), 'media-test-'));
after(() => rmSync(root, { recursive: true, force: true }));

const item = {
  file: 'photo.jpg',
  id: 'photo',
  collection: 'photos',
  title: 'Synthetic',
  alt: 'A grey rectangle',
  caption: 'Fixture',
  placeholder: true
};

async function source(items) {
  const dir = mkdtempSync(join(root, 'source-'));
  // A rotated JPEG carrying GPS, camera and author fields.
  await sharp({
    create: { width: 1000, height: 600, channels: 3, background: '#888' }
  })
    .jpeg()
    .withExif({
      IFD0: { Make: 'SecretCam', Artist: 'Someone' },
      IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '38/1 0/1 0/1' }
    })
    .withMetadata({ orientation: 6 })
    .toFile(join(dir, 'photo.jpg'));
  writeFileSync(join(dir, 'media.json'), JSON.stringify({ items }));
  return dir;
}

const target = () => {
  const dir = mkdtempSync(join(root, 'out-'));
  return { out: join(dir, 'media'), manifest: join(dir, 'manifest.json') };
};

test('strips metadata, applies orientation and never upscales', async () => {
  const dir = await source([item]);
  assert.ok((await sharp(join(dir, 'photo.jpg')).metadata()).exif);
  const options = target();
  await publish(dir, options);

  const [asset] = JSON.parse(readFileSync(options.manifest, 'utf8')).assets;
  assert.deepEqual([asset.width, asset.height], [600, 1000]);
  assert.deepEqual(
    asset.sources.map((s) => s.width),
    [600]
  );
  for (const file of readdirSync(options.out)) {
    const path = join(options.out, file);
    assert.equal((await sharp(path).metadata()).exif, undefined);
    assert.ok(!readFileSync(path).includes('SecretCam'));
  }
  assert.ok(!readFileSync(options.manifest, 'utf8').includes('photo.jpg'));
});

test('a rerun gives the same files and manifest', async () => {
  const dir = await source([item]);
  const options = target();
  await publish(dir, options);
  const before = readFileSync(options.manifest, 'utf8');
  const files = readdirSync(options.out);
  await publish(dir, options);
  assert.equal(readFileSync(options.manifest, 'utf8'), before);
  assert.deepEqual(readdirSync(options.out), files);
});

test('a dry run writes nothing', async () => {
  const options = target();
  await publish(await source([item]), { ...options, dryRun: true });
  assert.throws(() => readFileSync(options.manifest));
  assert.throws(() => readdirSync(options.out));
});

test('rejects unsafe or incomplete drafts before writing', async () => {
  const outside = join(root, 'outside.jpg');
  writeFileSync(outside, 'x');
  const cases = [
    [{ file: '../outside.jpg' }, /outside the source/],
    [{ file: '*.jpg' }, /without patterns/],
    [{ file: 'link.jpg' }, /not a regular file/],
    [{ file: 'media.json' }, /unsupported format/],
    [{ alt: '' }, /alt is required/],
    [{ gps: '1,2' }, /unknown field/]
  ];
  for (const [change, expected] of cases) {
    const dir = await source([{ ...item, ...change }]);
    symlinkSync(outside, join(dir, 'link.jpg'));
    const options = target();
    await assert.rejects(publish(dir, options), expected);
    assert.throws(() => readdirSync(options.out));
  }
  await assert.rejects(publish(process.cwd()), /outside the repository/);
});

const hasFfmpeg = (() => {
  try {
    execFileSync('ffmpeg', ['-version']);
    return true;
  } catch {
    return false;
  }
})();

test('strips video metadata', { skip: !hasFfmpeg && 'no ffmpeg' }, async () => {
  const dir = await source([
    {
      ...item,
      file: 'clip.mov',
      id: 'clip',
      collection: 'films',
      speech: false
    }
  ]);
  execFileSync('ffmpeg', [
    ...['-loglevel', 'error', '-f', 'lavfi', '-i', 'color=gray:s=320x240:d=1'],
    ...['-metadata', 'location=+38.0000-077.0000/'],
    ...['-metadata', 'comment=SecretCam'],
    join(dir, 'clip.mov')
  ]);
  const options = target();
  await publish(dir, options);
  for (const file of readdirSync(options.out)) {
    const bytes = readFileSync(join(options.out, file));
    assert.ok(!bytes.includes('SecretCam'), file);
    assert.ok(!bytes.includes('+38.0000'), file);
  }
});

test('the committed manifest is valid', () => {
  // The schema itself keeps real media out of repository paths.
  const manifest = parseManifest(
    JSON.parse(readFileSync('content/media/manifest.json', 'utf8'))
  );
  const image = {
    id: 'sample',
    kind: 'image',
    collection: 'photos',
    title: 'Sample',
    alt: 'Sample',
    caption: 'Sample',
    placeholder: true,
    width: 800,
    height: 500,
    sources: [{ src: '/Users/me/a.jpg', width: 800 }]
  };
  assert.ok(Array.isArray(manifest.assets));
  assert.throws(
    () => parseManifest({ schemaVersion: 1, assets: [image] }),
    /invalid media path/
  );
});
