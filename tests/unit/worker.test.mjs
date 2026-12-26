import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { INDEX_KEY } from '../../scripts/media/catalog.mjs';
import { simulate } from './helpers.mjs';

const HOST = 'https://media.moeezsohail.com';
const KEY = 'v1/ridge/0123456789abcdef/800.webp';
const FILM = 'v1/ridge/0123456789abcdef/720p.mp4';
const HIDDEN = 'v1/hidden/0123456789abcdef/800.webp';
const body = '0123456789';

let mf, bucket;
const index = (published) =>
  bucket.put(
    INDEX_KEY,
    JSON.stringify({
      assets: {
        ridge: { published, objects: { [KEY]: 10, [FILM]: 10 } },
        hidden: { published: false, objects: { [HIDDEN]: 10 } }
      }
    })
  );
const get = (path, init) => mf.dispatchFetch(`${HOST}/${path}`, init);

before(async () => {
  ({ mf, bucket } = await simulate());
  for (const key of [KEY, FILM, HIDDEN, 'v1/other/0123456789abcdef/800.webp']) {
    await bucket.put(key, body);
  }
  await index(true);
});
after(() => mf.dispose());

test('serves a published object with immutable caching', async () => {
  for (let attempt = 0; attempt < 2; attempt++) {
    const response = await get(KEY);
    assert.equal(response.status, 200);
    assert.equal(await response.text(), body);
    const headers = Object.fromEntries(response.headers);
    assert.equal(headers['content-type'], 'image/webp');
    assert.equal(
      headers['cache-control'],
      'public, max-age=31536000, immutable'
    );
    assert.equal(headers['accept-ranges'], 'bytes');
    assert.equal(headers['x-content-type-options'], 'nosniff');
    assert.ok(headers.etag);
  }
});

test('answers byte ranges, before and after the edge cache fills', async () => {
  const cases = [
    ['bytes=2-4', 206, '234', 'bytes 2-4/10'],
    ['bytes=7-', 206, '789', 'bytes 7-9/10'],
    ['bytes=-2', 206, '89', 'bytes 8-9/10'],
    ['bytes=0-99', 206, body, 'bytes 0-9/10']
  ];
  for (let attempt = 0; attempt < 2; attempt++) {
    for (const [range, status, text, contentRange] of cases) {
      const response = await get(FILM, { headers: { Range: range } });
      assert.equal(response.status, status, range);
      assert.equal(await response.text(), text, range);
      assert.equal(response.headers.get('content-range'), contentRange);
    }
  }
  const beyond = await get(FILM, { headers: { Range: 'bytes=50-' } });
  assert.equal(beyond.status, 416);
});

test('supports HEAD and revalidation', async () => {
  const head = await get(KEY, { method: 'HEAD' });
  assert.equal(head.status, 200);
  assert.equal(head.headers.get('content-length'), '10');
  const again = await get(KEY, {
    headers: { 'If-None-Match': head.headers.get('etag') }
  });
  assert.equal(again.status, 304);
});

test('serves nothing that is not published', async () => {
  for (const path of [
    HIDDEN,
    'v1/other/0123456789abcdef/800.webp',
    INDEX_KEY,
    '',
    'v1/',
    `${KEY}?download=1`,
    KEY.replace('webp', 'jpg'),
    KEY.replace('v1/', 'v1/%2e%2e/'),
    KEY.replace('ridge', 'Ridge')
  ]) {
    const response = await get(path);
    assert.equal(response.status, 404, path);
    assert.equal(response.headers.get('cache-control'), 'no-store');
  }
});

test('is read only', async () => {
  for (const method of ['PUT', 'POST', 'DELETE', 'PATCH']) {
    assert.equal((await get(KEY, { method })).status, 405, method);
  }
  assert.ok(await bucket.head(KEY));
  const source = readFileSync('workers/media/src/index.ts', 'utf8');
  assert.doesNotMatch(source, /MEDIA\.(put|delete|list|createMultipart)/);
});

test('limits cross-site use', async () => {
  const site = 'https://moeezsohail.com';
  const own = await get(KEY, {
    headers: { Origin: site, Referer: `${site}/photos/` }
  });
  assert.equal(own.headers.get('access-control-allow-origin'), site);
  assert.equal(own.headers.get('vary'), 'Origin');
  for (const headers of [
    { Referer: 'https://example.com/page' },
    { Origin: 'https://example.com' }
  ]) {
    const response = await get(KEY, { headers });
    assert.equal(response.status, 403);
    assert.equal(response.headers.get('access-control-allow-origin'), null);
  }
  const preflight = await get(KEY, {
    method: 'OPTIONS',
    headers: { Origin: site }
  });
  assert.equal(preflight.status, 204);
  assert.equal(
    preflight.headers.get('access-control-allow-methods'),
    'GET, HEAD'
  );
});

test('unpublishing overrides copies already cached', async () => {
  assert.equal((await get(KEY)).status, 200);
  await index(false);
  assert.equal((await get(KEY)).status, 404);
  assert.equal(
    (await get(KEY, { headers: { Range: 'bytes=0-1' } })).status,
    404
  );
  await index(true);
});

test('fails closed on a damaged index and limits request rates', async () => {
  await bucket.put(INDEX_KEY, 'not json');
  assert.equal((await get(KEY)).status, 503);
  await index(true);

  const strict = await simulate({ limit: 2 });
  try {
    const statuses = [];
    for (let i = 0; i < 3; i++) {
      const response = await strict.mf.dispatchFetch(`${HOST}/${KEY}`);
      statuses.push(response.status);
      await response.arrayBuffer();
    }
    assert.deepEqual(statuses, [404, 404, 429]);
  } finally {
    await strict.mf.dispose();
  }
});

test('production allows only the live site and cannot bypass the Worker', () => {
  const text = readFileSync('workers/media/wrangler.jsonc', 'utf8');
  const config = JSON.parse(text.replace(/^\s*\/\/.*$/gm, ''));
  const { production } = config.env;
  assert.equal(production.vars.ALLOWED_ORIGINS, 'https://moeezsohail.com');
  for (const env of [config, ...Object.values(config.env)]) {
    assert.equal(env.workers_dev, false);
    assert.equal(env.preview_urls, false);
    assert.equal(env.cache, undefined);
  }
});

test('honours If-Range once the object is cached', async () => {
  const first = await get(FILM);
  await first.arrayBuffer();
  const current = first.headers.get('etag');
  for (const [validator, status, text] of [
    ['"stale"', 200, body],
    [current, 206, '23']
  ]) {
    const response = await get(FILM, {
      headers: { Range: 'bytes=2-3', 'If-Range': validator }
    });
    assert.equal(response.status, status);
    assert.equal(await response.text(), text);
  }
});
