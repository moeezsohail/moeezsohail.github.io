import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { convertV4MiniflareOptions, Miniflare } from 'miniflare';
import {
  createLink,
  deleteEdition,
  expiry,
  listLinks,
  loadPrivatePlan,
  planPrivate,
  readSpec,
  revokeLink,
  setVisibility,
  uploadPrivate
} from '../../scripts/media/private.mjs';

const HOST = 'https://watch.moeezsohail.com';
const root = new URL('../../workers/watch/', import.meta.url);
const esModule = (name) => ({
  type: 'ESModule',
  path: name,
  contents: stripTypeScriptTypes(
    readFileSync(new URL(`src/${name}`, root), 'utf8')
  )
});

let mf, store, spec, plan, link;
const get = (path, init) => mf.dispatchFetch(`${HOST}${path}`, init);
const token = (url) => url.split('/').pop();

before(async () => {
  mf = new Miniflare(
    convertV4MiniflareOptions({
      modules: [esModule('index.ts'), esModule('page.ts')],
      compatibilityDate: '2026-12-01',
      d1Databases: ['DB'],
      r2Buckets: ['MEDIA']
    })
  );
  const db = await mf.getD1Database('DB');
  for (const file of readdirSync(new URL('migrations/', root))) {
    const sql = readFileSync(new URL(`migrations/${file}`, root), 'utf8')
      .replace(/--.*$/gm, '')
      .split(';')
      .filter((statement) => statement.trim());
    for (const statement of sql) await db.prepare(statement).run();
  }
  store = { db, bucket: await mf.getR2Bucket('MEDIA'), origin: HOST };

  // A synthetic 1440p export with a tone, larger than the 1080p encode.
  const folder = mkdtempSync(join(tmpdir(), 'watch-test-'));
  execFileSync('ffmpeg', [
    ...['-v', 'error', '-f', 'lavfi', '-i', 'testsrc=s=2560x1440:r=24:d=1'],
    ...['-f', 'lavfi', '-i', 'sine=d=1', '-c:v', 'libx264', '-preset'],
    ...['ultrafast', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest'],
    ...['-metadata', 'comment=secret', join(folder, 'synthetic.mp4')]
  ]);
  writeFileSync(
    join(folder, 'film.json'),
    JSON.stringify({
      film: 'synthetic',
      title: 'Synthetic <film>',
      edition: 'private-cut',
      file: 'synthetic.mp4'
    })
  );
  spec = readSpec(join(folder, 'film.json'));
  plan = await planPrivate(spec);
  await uploadPrivate(store, spec, plan);
  link = await createLink(store, spec.id, { label: 'test' });
});
after(() => mf.dispose());

test('plans a lossless original, smaller renditions and a poster', async () => {
  assert.deepEqual(Object.keys(plan.variants).sort(), [
    '1080p',
    '4k',
    '720p',
    'poster'
  ]);
  assert.equal((await loadPrivatePlan(spec)).digest, plan.digest);
  const tags = execFileSync('ffprobe', [
    ...['-v', 'error', '-show_format', join(spec.directory, '4k.mp4')]
  ]).toString();
  assert.doesNotMatch(tags, /secret/);
});

test('a link opens a page that reveals nothing in its preview', async () => {
  const response = await get(`/${token(link.url)}`);
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /<title>A private film from Moeez Sohail<\/title>/);
  assert.match(html, /<h1>Synthetic &#60;film&#62;<\/h1>/);
  assert.match(
    html,
    /1080p\.?[^>]*aria-pressed="true"|aria-pressed="true">1080p/
  );
  assert.match(html, />4K</);
  assert.equal(response.headers.get('cache-control'), 'private, no-store');
  assert.equal(response.headers.get('referrer-policy'), 'no-referrer');
  assert.match(response.headers.get('x-robots-tag'), /noindex/);
  assert.doesNotMatch(html, /r\/[a-f0-9]{32}/);
});

test('serves media by range, only through the link', async () => {
  const path = `/m/${token(link.url)}/4k`;
  const file = readFileSync(join(spec.directory, '4k.mp4'));
  const full = await get(path);
  assert.equal(full.status, 200);
  assert.deepEqual(Buffer.from(await full.arrayBuffer()), file);
  assert.equal(full.headers.get('cache-control'), 'private, no-store');
  const part = await get(path, { headers: { Range: 'bytes=10-19' } });
  assert.equal(part.status, 206);
  assert.equal(part.headers.get('content-range'), `bytes 10-19/${file.length}`);
  assert.deepEqual(
    Buffer.from(await part.arrayBuffer()),
    file.subarray(10, 20)
  );
  const tail = await get(path, { headers: { Range: 'bytes=-5' } });
  assert.deepEqual(Buffer.from(await tail.arrayBuffer()), file.subarray(-5));
  const beyond = await get(path, {
    headers: { Range: `bytes=${file.length}-` }
  });
  assert.equal(beyond.status, 416);
  const head = await get(path, { method: 'HEAD' });
  assert.equal(head.headers.get('content-length'), String(file.length));
  assert.equal((await get(`/m/${token(link.url)}/poster`)).status, 200);
});

test('refuses guesses, other paths and writes', async () => {
  const wrong = 'A'.repeat(43);
  const [{ variants }] = (
    await store.db.prepare('SELECT variants FROM editions').all()
  ).results;
  for (const path of [
    '/',
    `/${wrong}`,
    `/m/${wrong}/1080p`,
    `/m/${token(link.url)}/other`,
    `/${JSON.parse(variants)['4k'].key}`
  ]) {
    assert.equal((await get(path)).status, 404, path);
  }
  const post = await get(`/${token(link.url)}`, { method: 'POST' });
  assert.equal(post.status, 405);
});

test('keeps only a hash of each token', async () => {
  const rows = (await store.db.prepare('SELECT * FROM links').all()).results;
  assert.doesNotMatch(JSON.stringify(rows), new RegExp(token(link.url)));
  assert.doesNotMatch(
    JSON.stringify(await listLinks(store)),
    new RegExp(token(link.url))
  );
});

test('revoking one link leaves the others working', async () => {
  const other = await createLink(store, spec.id);
  const media = `/m/${token(other.url)}/1080p`;
  assert.equal((await get(media)).status, 200);
  await revokeLink(store, other.id);
  assert.equal((await get(media)).status, 404);
  assert.equal((await get(`/${token(other.url)}`)).status, 404);
  assert.equal((await get(`/m/${token(link.url)}/1080p`)).status, 200);
});

test('expired links and private editions serve nothing', async () => {
  const short = await createLink(store, spec.id, { expires: '1h' });
  await store.db
    .prepare('UPDATE links SET expires_at = ?1 WHERE id = ?2')
    .bind(new Date(Date.now() - 1000).toISOString(), short.id)
    .run();
  assert.equal((await get(`/${token(short.url)}`)).status, 404);
  assert.throws(() => expiry('soon'), /--expires/);

  await setVisibility(store, spec.id, 'private');
  assert.equal((await get(`/${token(link.url)}`)).status, 404);
  assert.equal((await get(`/m/${token(link.url)}/4k`)).status, 404);
  await assert.rejects(createLink(store, spec.id), /cannot be shared/);
  await assert.rejects(setVisibility(store, spec.id, 'public'), /unlisted/);
  await setVisibility(store, spec.id, 'unlisted');
});

test('replacing keeps links; deleting removes files and links', async () => {
  const before = (await store.bucket.list()).objects.map((o) => o.key);
  await uploadPrivate(store, spec, plan);
  const next = (await store.bucket.list()).objects.map((o) => o.key);
  assert.equal(next.length, before.length);
  assert.ok(next.every((key) => !before.includes(key)));
  assert.equal((await get(`/${token(link.url)}`)).status, 200);
  await assert.rejects(
    uploadPrivate(store, spec, plan, { budget: 1 }),
    /budget/
  );

  await deleteEdition(store, spec.id);
  assert.equal((await store.bucket.list()).objects.length, 0);
  assert.equal((await get(`/${token(link.url)}`)).status, 404);
});
