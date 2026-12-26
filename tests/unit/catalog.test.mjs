import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import sharp from 'sharp';
import { resolveAssets } from '../../lib/media/resolve.ts';
import { parseManifest } from '../../lib/media/validate.ts';
import { sanitizeCaptions } from '../../scripts/media/captions.mjs';
import {
  INDEX_KEY,
  loadPlan,
  plan,
  readIndex,
  storedBytes,
  unpublish,
  upload,
  verifyLive
} from '../../scripts/media/catalog.mjs';
import { main } from '../../scripts/media/cli.mjs';
import {
  publish,
  readDraft,
  writeManifest
} from '../../scripts/media/publish.mjs';
import {
  bindingStore,
  credentials,
  s3Store
} from '../../scripts/media/store.mjs';
import { simulate } from './helpers.mjs';

const root = mkdtempSync(join(tmpdir(), 'catalog-test-'));
let mf, bucket, store;

const photo = {
  file: 'photo.png',
  id: 'harbour',
  collection: 'photos',
  title: 'Synthetic',
  alt: 'A grey rectangle',
  caption: 'Fixture',
  placeholder: false
};
const film = {
  ...photo,
  file: 'clip.mp4',
  id: 'talk',
  collection: 'films',
  speech: true,
  captions: 'clip.vtt'
};
const vtt = `WEBVTT

NOTE filmed at 12 Private Road

1
00:00.000 --> 00:00.800 line:0
<v Someone>Hello there</v>
`;

function folder(items, captions = vtt) {
  const dir = mkdtempSync(join(root, 'source-'));
  writeFileSync(join(dir, 'media.json'), JSON.stringify({ items }));
  writeFileSync(join(dir, 'clip.vtt'), captions);
  execFileSync('ffmpeg', [
    ...['-loglevel', 'error', '-f', 'lavfi', '-i', 'color=gray:s=320x240:d=1'],
    join(dir, 'clip.mp4')
  ]);
  return sharp({
    create: { width: 4000, height: 6000, channels: 3, background: '#777' }
  })
    .png()
    .toFile(join(dir, 'photo.png'))
    .then(() => dir);
}

let source, planned;
before(async () => {
  ({ mf, bucket } = await simulate());
  store = bindingStore(bucket);
  source = await folder([photo, film]);
  planned = await plan(readDraft(source), join(root, 'planned'));
});
after(async () => {
  await mf.dispose();
  rmSync(root, { recursive: true, force: true });
});

const keys = async () => (await bucket.list()).objects.map((o) => o.key).sort();

test('plans content-addressed derivatives no larger than the web needs', async () => {
  for (const file of planned.files) {
    assert.match(
      file.key,
      /^v1\/(harbour|talk)\/[a-f0-9]{16}\/(800|1600|2400|720p|poster|captions)\.(webp|mp4|webm|vtt)$/
    );
    if (file.id === 'harbour') {
      const { width, height } = await sharp(file.body).metadata();
      assert.ok(Math.max(width, height) <= 2400);
    }
  }
  const [asset] = planned.assets;
  assert.deepEqual([asset.width, asset.height], [1600, 2400]);
  assert.deepEqual(await keys(), []);
});

test('uploads once, publishes and serves through the Worker', async () => {
  const first = await upload(store, planned);
  assert.equal(first.uploaded, planned.files.length);
  const again = await upload(store, planned);
  assert.deepEqual(again, { uploaded: 0, skipped: planned.files.length });

  for (const file of planned.files) {
    const response = await mf.dispatchFetch(
      `https://media.moeezsohail.com/${file.key}`
    );
    assert.equal(response.status, 200, file.key);
    assert.equal(response.headers.get('content-type'), file.type);
    assert.equal((await response.arrayBuffer()).byteLength, file.body.length);
  }
  assert.ok(!(await keys()).some((key) => /\.(png|vtt\.orig|mov)$/.test(key)));
});

test('publishes captions without notes or markup', () => {
  const track = planned.files.find((f) => f.key.endsWith('.vtt')).body;
  assert.equal(
    String(track),
    'WEBVTT\n\n00:00.000 --> 00:00.800\nHello there\n'
  );
  assert.equal(planned.assets[1].captions.srclang, 'en');
  assert.throws(() => sanitizeCaptions('1\n00:00 --> 00:01\nx'), /WebVTT/);
  assert.throws(
    () => sanitizeCaptions('WEBVTT\n\n00:02.000 --> 00:01.000\nx'),
    /timing/
  );
  assert.throws(() => sanitizeCaptions('WEBVTT\n'), /no cues/);
});

test('refuses films with speech and no captions, or undeclared speech', async () => {
  const uncaptioned = { ...film };
  delete uncaptioned.captions;
  const undeclared = { ...uncaptioned };
  delete undeclared.speech;
  for (const [item, expected] of [
    [uncaptioned, /need captions/],
    [undeclared, /whether the film has speech/],
    [{ ...film, captions: '../clip.vtt' }, /outside the source/],
    [{ ...photo, captions: 'clip.vtt' }, /for films/]
  ]) {
    const dir = await folder([item]);
    assert.throws(() => readDraft(dir), expected);
  }
});

test('the manifest accepts bucket keys and rejects unsafe ones', () => {
  const file = join(root, 'manifest.json');
  writeManifest(file, planned.assets);
  const manifest = parseManifest(JSON.parse(readFileSync(file, 'utf8')));
  const [image] = manifest.assets;
  const change = (patch) => () =>
    parseManifest({ schemaVersion: 1, assets: [{ ...image, ...patch }] });
  assert.throws(
    change({ sources: [{ src: '/media/real.webp', width: 1 }] }),
    /only placeholders/
  );
  assert.throws(
    change({
      sources: [{ src: 'v1/other/0123456789abcdef/800.webp', width: 1 }]
    }),
    /another asset/
  );

  assert.throws(() => resolveAssets(manifest.assets), /MEDIA_BASE_URL/);
  assert.throws(() => resolveAssets(manifest.assets, 'http://evil.test'));
  const [resolved] = resolveAssets(
    manifest.assets,
    'https://media.example.com'
  );
  assert.match(resolved.sources[0].src, /^https:\/\/media\.example\.com\/v1\//);
});

test('checks that referenced files are being served', async () => {
  const manifest = { assets: planned.assets };
  const send = (url, init) => mf.dispatchFetch(url, init);
  const base = 'https://media.moeezsohail.com';
  assert.deepEqual((await verifyLive(manifest, base, send)).missing, []);
  await assert.rejects(verifyLive(manifest, undefined, send), /base URL/);
});

test('unpublishing hides first and deletes only when asked', async () => {
  const served = async (key) =>
    (await mf.dispatchFetch(`https://media.moeezsohail.com/${key}`)).status;
  const mine = planned.files.filter((f) => f.id === 'harbour');

  assert.deepEqual(await unpublish(store, 'harbour'), {
    deleted: 0,
    unfinished: 0
  });
  assert.equal(await served(mine[0].key), 404);
  assert.ok(await bucket.head(mine[0].key));

  const done = await unpublish(store, 'harbour', { remove: true });
  assert.equal(done.deleted, mine.length);
  assert.equal(await bucket.head(mine[0].key), null);
  assert.ok(!('harbour' in (await readIndex(store)).index.assets));
  assert.ok('talk' in (await readIndex(store)).index.assets);
  await assert.rejects(unpublish(store, 'harbour'), /not found/);
});

test('stops before exceeding the storage budget', async () => {
  const before = await keys();
  await assert.rejects(upload(store, planned, { budget: 10 }), /budget/);
  assert.deepEqual(await keys(), before);
});

test('a failed upload publishes nothing and stays tracked', async () => {
  await unpublish(store, 'talk', { remove: true });
  let puts = 0;
  const flaky = {
    ...store,
    put: (key, ...rest) => {
      if (key.startsWith('v1/') && ++puts === 2) throw new Error('offline');
      return store.put(key, ...rest);
    }
  };
  await assert.rejects(upload(flaky, planned), /offline/);
  const { index } = await readIndex(store);
  assert.equal(index.assets.talk.published, false);
  for (const key of await keys()) {
    if (key.startsWith('v1/talk/')) assert.ok(key in index.assets.talk.pending);
  }
});

test('signs S3 requests and never overwrites or leaks', async () => {
  const sent = [];
  const s3 = s3Store(
    {
      accountId: 'acct',
      bucket: 'portfolio-media-staging',
      accessKeyId: 'AKEXAMPLE',
      secretAccessKey: 'very-secret-value'
    },
    async (request) => {
      sent.push(request);
      return new Response('<Error>AKEXAMPLE</Error>', {
        status: request.method === 'PUT' ? 412 : 403
      });
    }
  );
  assert.equal(
    await s3.put('v1/a/b.webp', 'x', { type: 'image/webp', create: true }),
    false
  );
  assert.equal(sent[0].headers.get('if-none-match'), '*');
  assert.match(sent[0].headers.get('authorization'), /^AWS4-HMAC-SHA256 /);
  assert.equal(
    sent[0].url,
    'https://acct.r2.cloudflarestorage.com/portfolio-media-staging/v1/a/b.webp'
  );
  await assert.rejects(s3.head('v1/a/b.webp'), (error) => {
    assert.doesNotMatch(error.message, /AKEXAMPLE|very-secret/);
    return true;
  });
  assert.throws(() => credentials('nowhere', {}), /No credentials/);
});

test('staging and production send only the reviewed files', async (t) => {
  t.mock.method(console, 'log', () => {});
  const manifest = join(root, 'untouched.json');
  const out = join(root, 'review');
  const flags = ['--manifest', manifest, '--out', out];
  const upload = (...extra) =>
    main(['upload', ...extra, '--env', 'production', ...flags]);

  await assert.rejects(upload(), /run plan first/);
  await main(['plan', await folder([photo]), ...flags]);
  const reviewed = loadPlan(out);
  await assert.rejects(upload(), /Not uploaded.*--approve [a-f0-9]{16}/s);
  await assert.rejects(upload('some-folder'), /without a folder/);

  // Editing a reviewed file or its details voids the approval.
  const plan = join(out, 'plan.json');
  const original = readFileSync(plan, 'utf8');
  writeFileSync(plan, original.replace('A grey rectangle', 'Something else'));
  await assert.rejects(upload('--approve', reviewed.digest), /Not uploaded/);
  writeFileSync(plan, original);
  writeFileSync(join(out, reviewed.files[0].key), 'swapped');
  await assert.rejects(upload('--approve', reviewed.digest), /changed since/);

  assert.throws(() => readFileSync(manifest));
  await assert.rejects(
    main(['unpublish', 'harbour', '--env', 'production', '--delete']),
    /permanent/
  );
});

test('uploading a hidden asset never brings back what was withdrawn', async () => {
  const old = 'v1/harbour/0000000000000000/800.webp';
  const mine = planned.files.filter((f) => f.id === 'harbour');
  await upload(store, {
    assets: [planned.assets[0]],
    files: [
      { key: old, id: 'harbour', body: Buffer.from('old'), type: 'image/webp' }
    ]
  });
  await unpublish(store, 'harbour');
  await upload(store, { assets: [planned.assets[0]], files: mine });

  const served = async (key) =>
    (await mf.dispatchFetch(`https://media.moeezsohail.com/${key}`)).status;
  assert.equal(await served(mine[0].key), 200);
  assert.equal(await served(old), 404);
  await unpublish(store, 'harbour', { remove: true });
  assert.equal(await bucket.head(old), null);
});

test('real media cannot be written into the site', async () => {
  const out = join(root, 'public-media');
  await assert.rejects(
    publish(await folder([photo]), { out }),
    /only placeholders/
  );
  assert.throws(() => readdirSync(out));
});

test('a half-finished update serves only what was already published', async () => {
  const served = async (key) =>
    (await mf.dispatchFetch(`https://media.moeezsohail.com/${key}`)).status;
  const mine = planned.files.filter((f) => f.id === 'harbour');
  const next = ['a', 'b'].map((n) => ({
    key: `v1/harbour/${n.repeat(16)}/800.webp`,
    id: 'harbour',
    body: Buffer.from(n),
    type: 'image/webp'
  }));
  await upload(store, { assets: [planned.assets[0]], files: mine });
  const flaky = {
    ...store,
    put: (key, ...rest) => {
      if (key === next[1].key) throw new Error('offline');
      return store.put(key, ...rest);
    }
  };
  const update = { assets: [planned.assets[0]], files: next };
  await assert.rejects(upload(flaky, update), /offline/);
  assert.equal(await served(mine[0].key), 200);
  assert.equal(await served(next[0].key), 404);

  // Unpublishing while an upload runs wins.
  const interrupted = {
    ...store,
    put: async (key, ...rest) => {
      const done = await store.put(key, ...rest);
      if (key === next[1].key) await unpublish(store, 'harbour');
      return done;
    }
  };
  await assert.rejects(upload(interrupted, update), /unpublished during/);
  for (const file of [...mine, ...next]) {
    assert.equal(await served(file.key), 404);
  }
  const { deleted } = await unpublish(store, 'harbour', { remove: true });
  assert.equal(deleted, mine.length + next.length);
  await unpublish(store, 'harbour', { remove: true });
  await assert.rejects(unpublish(store, 'constructor'), /not found/);
});

test('the storage budget counts assets that are new', async () => {
  const file = {
    key: `v1/brand-new/${'c'.repeat(16)}/800.webp`,
    id: 'brand-new',
    body: Buffer.alloc(100),
    type: 'image/webp'
  };
  const budget = storedBytes((await readIndex(store)).index) + 99;
  await assert.rejects(
    upload(store, { assets: [{ id: 'brand-new' }], files: [file] }, { budget }),
    /budget/
  );
  assert.equal(await bucket.head(file.key), null);
});

test('deleting during an upload never leaves an untracked file', async () => {
  const files = ['d', 'e'].map((n) => ({
    key: `v1/race/${n.repeat(16)}/800.webp`,
    id: 'race',
    body: Buffer.from(n),
    type: 'image/webp'
  }));
  let removed;
  const racing = {
    ...store,
    put: async (key, ...rest) => {
      // Delete completes just before the second object is written.
      if (key === files[1].key) {
        await unpublish(store, 'race');
        removed = await unpublish(store, 'race', { remove: true });
      }
      return store.put(key, ...rest);
    }
  };
  await assert.rejects(
    upload(racing, { assets: [{ id: 'race' }], files }),
    /unpublished during/
  );
  assert.equal(removed.unfinished, 2);
  assert.ok(await bucket.head(files[1].key));
  const { index } = await readIndex(store);
  assert.ok(files[1].key in index.assets.race.retired);

  await unpublish(store, 'race', { remove: true });
  assert.equal(await bucket.head(files[1].key), null);
  assert.ok(!('race' in (await readIndex(store)).index.assets));
});

test('two uploads at once cannot exceed the budget together', async () => {
  const one = (id) => ({
    assets: [{ id }],
    files: [
      {
        key: `v1/${id}/${'f'.repeat(16)}/800.webp`,
        id,
        body: Buffer.alloc(100),
        type: 'image/webp'
      }
    ]
  });
  const budget = storedBytes((await readIndex(store)).index) + 150;
  let other = false;
  const contended = {
    ...store,
    put: async (key, ...rest) => {
      // Another upload reserves space between this one's read and write.
      if (key === INDEX_KEY && !other) {
        other = true;
        await upload(store, one('first'), { budget });
      }
      return store.put(key, ...rest);
    }
  };
  await assert.rejects(upload(contended, one('second'), { budget }), /budget/);
  assert.equal(await bucket.head(one('second').files[0].key), null);
});

test('replacing a placeholder removes the files nothing lists any more', () => {
  const site = mkdtempSync(join(root, 'site-'));
  const manifest = join(site, 'content/media/manifest.json');
  const media = join(site, 'public/media');
  mkdirSync(media, { recursive: true });
  const item = (src) => ({
    id: 'project-x',
    kind: 'image',
    collection: 'projects',
    title: 'X',
    alt: 'X',
    caption: 'X',
    placeholder: src.startsWith('/'),
    width: 800,
    height: 500,
    sources: [{ src, width: 800 }]
  });
  writeFileSync(join(media, 'old.webp'), 'old');
  writeManifest(manifest, [item('/media/old.webp')]);
  const real = item(`v1/project-x/${'a'.repeat(16)}/800.webp`);

  assert.deepEqual(writeManifest(manifest, [real]), []);
  writeManifest(manifest, [item('/media/old.webp')]);
  assert.deepEqual(readdirSync(media), ['old.webp']);
  assert.deepEqual(writeManifest(manifest, [real], [], true), [
    '/media/old.webp'
  ]);
  assert.deepEqual(readdirSync(media), []);
});

test('an upload cannot start while its id is being deleted', async () => {
  const asset = { id: 'closing' };
  const files = [
    {
      key: `v1/closing/${'9'.repeat(16)}/800.webp`,
      id: 'closing',
      body: Buffer.from('z'),
      type: 'image/webp'
    }
  ];
  await upload(store, { assets: [asset], files });
  const busy = {
    ...store,
    delete: async (key) => {
      await assert.rejects(
        upload(store, { assets: [asset], files }),
        /being deleted/
      );
      return store.delete(key);
    }
  };
  await unpublish(busy, 'closing', { remove: true });
  assert.equal(await bucket.head(files[0].key), null);
  // Once finished, the id can be used again.
  assert.equal((await upload(store, { assets: [asset], files })).uploaded, 1);
});

test('a committed placeholder is removed without touching the bucket', async () => {
  const site = mkdtempSync(join(root, 'site-'));
  const manifest = join(site, 'content/media/manifest.json');
  const media = join(site, 'public/media');
  mkdirSync(media, { recursive: true });
  writeFileSync(join(media, 'stand-in.webp'), 'x');
  writeManifest(manifest, [
    {
      id: 'stand-in',
      kind: 'image',
      collection: 'photos',
      title: 'X',
      alt: 'X',
      caption: 'X',
      placeholder: true,
      width: 800,
      height: 500,
      sources: [{ src: '/media/stand-in.webp', width: 800 }]
    }
  ]);
  // No production credentials exist here, so opening the store would throw.
  await main([
    'unpublish',
    'stand-in',
    '--env',
    'production',
    '--manifest',
    manifest
  ]);
  assert.deepEqual(JSON.parse(readFileSync(manifest, 'utf8')).assets, []);
  assert.deepEqual(readdirSync(media), []);
});

test('a weak tag from a compressed response still matches on write', async () => {
  const sent = [];
  const remote = s3Store(
    { accountId: 'a', bucket: 'b', accessKeyId: 'k', secretAccessKey: 's' },
    async (request) => {
      sent.push(request);
      return new Response('{}', { headers: { ETag: 'W/"abc"' } });
    }
  );
  const { etag } = await remote.read('_index/published.json');
  await remote.put('_index/published.json', '{}', { type: 'x', etag });
  assert.equal(sent[1].headers.get('If-Match'), '"abc"');
});

test('showcase films keep their audio and get a rendition per screen', async () => {
  const dir = await folder([
    { ...film, id: 'short', speech: false, showcase: true, posterAt: 0.5 }
  ]);
  const media = join(dir, 'clip.mp4');
  execFileSync('ffmpeg', [
    ...['-loglevel', 'error', '-y'],
    ...['-f', 'lavfi', '-i', 'testsrc2=s=1920x1080:r=24000/1001:d=1'],
    ...['-f', 'lavfi', '-i', 'sine=duration=1', '-c:a', 'aac'],
    ...['-timecode', '01:00:00:00', media]
  ]);
  const { assets, files } = await plan(readDraft(dir), join(root, 'showcase'));
  const [asset] = assets;
  assert.deepEqual(
    asset.sources.map((s) => [s.src.split('/').at(-1), s.type, s.media]),
    [
      ['720p.mp4', 'video/mp4', '(max-width: 767px)'],
      ['1080p.mp4', 'video/mp4', undefined]
    ]
  );
  assert.deepEqual([asset.width, asset.height], [1920, 1080]);

  const audio = (path) =>
    String(
      execFileSync('ffmpeg', [
        ...['-v', 'error', '-i', path, '-map', '0:a'],
        ...['-c', 'copy', '-f', 'md5', '-']
      ])
    );
  for (const { src } of asset.sources) {
    const path = join(root, 'showcase', src);
    assert.equal(audio(path), audio(media));
    const body = files.find((f) => f.key === src).body;
    assert.ok(body.indexOf('moov') < body.indexOf('mdat'), 'fast start');
  }
});

test('refuses film-only settings on photos', async () => {
  for (const extra of [{ showcase: true }, { posterAt: 1 }]) {
    const dir = await folder([{ ...photo, ...extra }]);
    assert.throws(() => readDraft(dir), /are for films/);
  }
});
