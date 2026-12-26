// Read-only delivery of published web derivatives from a private R2 bucket.
// Only keys listed in the published index are served; nothing can be listed.

/** The binding is narrowed so this Worker cannot write to the bucket. */
type Bucket = Pick<R2Bucket, 'get' | 'head'>;

export type Env = {
  MEDIA: Bucket;
  /** Comma-separated site origins allowed to embed media. */
  ALLOWED_ORIGINS: string;
  RATE_LIMITER?: RateLimit;
  /** Seconds the published index is cached; unpublishing takes this long. */
  INDEX_TTL?: string;
};

const INDEX_KEY = '_index/published.json';
const KEY =
  /^v1\/[a-z0-9-]{1,64}\/[a-f0-9]{16}\/[a-z0-9-]{1,32}\.(webp|mp4|webm|vtt)$/;
const TYPES: Record<string, string> = {
  webp: 'image/webp',
  mp4: 'video/mp4',
  webm: 'video/webm',
  vtt: 'text/vtt; charset=utf-8'
};
const IMMUTABLE = 'public, max-age=31536000, immutable';
/** Larger objects are always read from R2 instead of the edge cache. */
const MAX_CACHED = 100 * 1024 * 1024;

const indexCache = new WeakMap<Bucket, { keys: Set<string>; until: number }>();
const filling = new Set<string>();

async function publishedKeys(env: Env): Promise<Set<string>> {
  const cached = indexCache.get(env.MEDIA);
  if (cached && cached.until > Date.now()) return cached.keys;

  const keys = new Set<string>();
  const object = await env.MEDIA.get(INDEX_KEY);
  if (object) {
    const index = await object.json<{
      assets: Record<
        string,
        { published: boolean; objects: Record<string, number> }
      >;
    }>();
    for (const asset of Object.values(index.assets)) {
      if (asset.published !== true) continue;
      for (const key of Object.keys(asset.objects)) keys.add(key);
    }
  }
  const ttl = Number(env.INDEX_TTL ?? 60);
  indexCache.set(env.MEDIA, { keys, until: Date.now() + ttl * 1000 });
  return keys;
}

const allowedOrigins = (env: Env) =>
  new Set(env.ALLOWED_ORIGINS.split(',').map((origin) => origin.trim()));

const originOf = (url: string) => {
  try {
    return new URL(url).origin;
  } catch {
    return 'invalid';
  }
};

/** Adds the headers that depend on who is asking, after any cache lookup. */
function reply(
  request: Request,
  env: Env,
  body: BodyInit | null,
  status: number,
  headers: HeadersInit = {}
) {
  const result = new Headers(headers);
  const origin = request.headers.get('Origin');
  if (origin && allowedOrigins(env).has(origin)) {
    result.set('Access-Control-Allow-Origin', origin);
    result.set(
      'Access-Control-Expose-Headers',
      'Accept-Ranges, Content-Length, Content-Range'
    );
  }
  result.set('Vary', 'Origin');
  result.set('X-Content-Type-Options', 'nosniff');
  result.set('Content-Security-Policy', "default-src 'none'");
  result.set('Cross-Origin-Resource-Policy', 'cross-origin');
  if (status >= 400) result.set('Cache-Control', 'no-store');
  return new Response(request.method === 'HEAD' ? null : body, {
    status,
    headers: result
  });
}

/** One `bytes=` range within the object; null means serve it whole. */
function parseRange(header: string | null, size: number) {
  const match = /^bytes=(\d*)-(\d*)$/.exec(header ?? '');
  if (!match || (!match[1] && !match[2])) return null;
  const [, from, to] = match;
  if (!from) {
    const length = Math.min(Number(to), size);
    return length > 0
      ? { start: size - length, end: size - 1 }
      : 'unsatisfiable';
  }
  const start = Number(from);
  const end = to ? Math.min(Number(to), size - 1) : size - 1;
  if (to && Number(to) < start) return null;
  return start < size ? { start, end } : 'unsatisfiable';
}

const objectHeaders = (key: string, etag: string) => ({
  'Content-Type': TYPES[key.slice(key.lastIndexOf('.') + 1)],
  'Cache-Control': IMMUTABLE,
  'Accept-Ranges': 'bytes',
  ETag: etag
});

const matchesEtag = (header: string | null, etag: string) =>
  !!header &&
  header.split(',').some((tag) => {
    const value = tag.trim().replace(/^W\//, '');
    return value === '*' || value === etag;
  });

/** Fills the edge cache with the whole object; ranges are then cut from it. */
async function fill(env: Env, key: string, cacheKey: string) {
  if (filling.has(cacheKey)) return;
  filling.add(cacheKey);
  try {
    const object = await env.MEDIA.get(key);
    if (!object) return;
    await caches.default.put(
      cacheKey,
      new Response(object.body, {
        headers: {
          ...objectHeaders(key, object.httpEtag),
          'Content-Length': String(object.size)
        }
      })
    );
  } finally {
    filling.delete(cacheKey);
  }
}

async function serve(
  request: Request,
  env: Env,
  ctx: ExecutionContext,
  key: string,
  cacheKey: string
): Promise<Response> {
  const range = request.headers.get('Range');
  const condition = request.headers.get('If-None-Match');

  // The edge cache cannot weigh If-Range, so those requests go to the bucket.
  if (request.method === 'GET' && !(range && request.headers.has('If-Range'))) {
    const lookup = new Headers();
    if (range) lookup.set('Range', range);
    if (condition) lookup.set('If-None-Match', condition);
    const hit = await caches.default.match(
      new Request(cacheKey, { headers: lookup })
    );
    if (hit) return reply(request, env, hit.body, hit.status, hit.headers);
  }

  const head = await env.MEDIA.head(key);
  if (!head) return reply(request, env, 'Not found', 404);
  const headers: Record<string, string> = objectHeaders(key, head.httpEtag);

  if (matchesEtag(condition, head.httpEtag)) {
    return reply(request, env, null, 304, headers);
  }
  if (request.method === 'HEAD') {
    headers['Content-Length'] = String(head.size);
    return reply(request, env, null, 200, headers);
  }

  const ifRange = request.headers.get('If-Range');
  const wanted =
    ifRange && ifRange !== head.httpEtag ? null : parseRange(range, head.size);
  if (wanted === 'unsatisfiable') {
    return reply(request, env, 'Range not satisfiable', 416, {
      'Content-Range': `bytes */${head.size}`
    });
  }

  if (wanted) {
    const length = wanted.end - wanted.start + 1;
    const part = await env.MEDIA.get(key, {
      range: { offset: wanted.start, length }
    });
    if (!part) return reply(request, env, 'Not found', 404);
    headers['Content-Length'] = String(length);
    headers['Content-Range'] =
      `bytes ${wanted.start}-${wanted.end}/${head.size}`;
    if (head.size <= MAX_CACHED) ctx.waitUntil(fill(env, key, cacheKey));
    return reply(request, env, part.body, 206, headers);
  }

  const object = await env.MEDIA.get(key);
  if (!object) return reply(request, env, 'Not found', 404);
  headers['Content-Length'] = String(object.size);
  const response = new Response(object.body, { headers });
  if (object.size <= MAX_CACHED) {
    ctx.waitUntil(caches.default.put(cacheKey, response.clone()));
  }
  return reply(request, env, response.body, 200, headers);
}

const worker = {
  async fetch(request: Request, env: Env, ctx: ExecutionContext) {
    const { method } = request;
    // First, so that every kind of request counts.
    if (env.RATE_LIMITER) {
      const client = request.headers.get('CF-Connecting-IP') ?? 'unknown';
      const { success } = await env.RATE_LIMITER.limit({ key: client });
      if (!success) {
        return reply(request, env, 'Too many requests', 429, {
          'Retry-After': '60'
        });
      }
    }

    if (method === 'OPTIONS') {
      return reply(request, env, null, 204, {
        'Access-Control-Allow-Methods': 'GET, HEAD',
        'Access-Control-Allow-Headers': 'Range',
        'Access-Control-Max-Age': '86400'
      });
    }
    if (method !== 'GET' && method !== 'HEAD') {
      return reply(request, env, 'Method not allowed', 405, {
        Allow: 'GET, HEAD, OPTIONS'
      });
    }

    // Deters casual hotlinking only: clients can omit both headers.
    const allowed = allowedOrigins(env);
    const origin = request.headers.get('Origin');
    const referer = request.headers.get('Referer');
    if (
      (origin && !allowed.has(origin)) ||
      (referer && !allowed.has(originOf(referer)))
    ) {
      return reply(request, env, 'Forbidden', 403);
    }

    // Exact paths only. Query strings would defeat caching.
    const url = new URL(request.url);
    const key = url.pathname.slice(1);
    if (url.search || !KEY.test(key)) {
      return reply(request, env, 'Not found', 404);
    }

    try {
      // Checked before the cache, so unpublishing overrides cached copies.
      if (!(await publishedKeys(env)).has(key)) {
        return reply(request, env, 'Not found', 404);
      }
      return await serve(request, env, ctx, key, url.origin + url.pathname);
    } catch (error) {
      console.error('media request failed', key, (error as Error).message);
      return reply(request, env, 'Unavailable', 503);
    }
  }
};

export default worker;
