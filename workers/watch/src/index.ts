// Private sharing: the viewing page and the media bytes, both behind the same
// link check. Nothing here is cached at the edge, and URLs are never logged.
import { unavailablePage, watchPage, type Film } from './page.ts';

export type Env = {
  DB: D1Database;
  /** Narrowed so this Worker cannot write to the bucket. */
  MEDIA: Pick<R2Bucket, 'get'>;
  RATE_LIMITER?: RateLimit;
};

const PAGE = /^\/([A-Za-z0-9_-]{43})$/;
const MEDIA = /^\/m\/([A-Za-z0-9_-]{43})\/(720p|1080p|4k|poster)$/;

const HEADERS = {
  'Cache-Control': 'private, no-store',
  'Content-Security-Policy':
    "default-src 'none'; style-src 'self'; script-src 'self'; img-src 'self' data: blob:; media-src 'self'; font-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  'Cross-Origin-Resource-Policy': 'same-origin',
  'Referrer-Policy': 'no-referrer',
  'Strict-Transport-Security': 'max-age=31536000',
  'X-Content-Type-Options': 'nosniff',
  'X-Robots-Tag': 'noindex, nofollow, noarchive'
};

function reply(
  request: Request,
  body: BodyInit | null,
  status: number,
  headers: HeadersInit = {}
) {
  const result = new Headers(headers);
  for (const [name, value] of Object.entries(HEADERS)) result.set(name, value);
  return new Response(request.method === 'HEAD' ? null : body, {
    status,
    headers: result
  });
}

const html = (request: Request, body: string, status: number) =>
  reply(request, body, status, {
    'Content-Type': 'text/html; charset=utf-8'
  });

const sha256 = async (text: string) =>
  [
    ...new Uint8Array(
      await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
    )
  ]
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');

/** The film a token may watch right now, or null. */
async function lookup(env: Env, token: string): Promise<Film | null> {
  const row = await env.DB.prepare(
    `SELECT f.title, f.description, e.variants
       FROM links l
       JOIN editions e ON e.id = l.edition_id
       JOIN films f ON f.id = e.film_id
      WHERE l.token_sha256 = ?1
        AND l.revoked_at IS NULL
        AND (l.expires_at IS NULL OR l.expires_at > ?2)
        AND e.visibility = 'unlisted'`
  )
    .bind(await sha256(token), new Date().toISOString())
    .first<{ title: string; description: string; variants: string }>();
  return row && { ...row, variants: JSON.parse(row.variants) };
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

async function serve(
  request: Request,
  env: Env,
  name: string,
  { key, size }: { key: string; size: number }
) {
  const headers: Record<string, string> = {
    'Content-Type': name === 'poster' ? 'image/webp' : 'video/mp4',
    'Content-Disposition': 'inline',
    'Accept-Ranges': 'bytes'
  };
  if (request.method === 'HEAD') {
    headers['Content-Length'] = String(size);
    return reply(request, null, 200, headers);
  }
  const range = parseRange(request.headers.get('Range'), size);
  if (range === 'unsatisfiable') {
    return reply(request, null, 416, { 'Content-Range': `bytes */${size}` });
  }
  const length = range ? range.end - range.start + 1 : size;
  const object = await env.MEDIA.get(
    key,
    range ? { range: { offset: range.start, length } } : undefined
  );
  if (!object) return reply(request, 'Not found', 404);
  headers['Content-Length'] = String(length);
  if (range) {
    headers['Content-Range'] = `bytes ${range.start}-${range.end}/${size}`;
  }
  return reply(request, object.body, range ? 206 : 200, headers);
}

const worker = {
  async fetch(request: Request, env: Env) {
    const url = new URL(request.url);
    // A link sent in the clear would expose its token.
    if (url.protocol === 'http:' && url.hostname.endsWith('.com')) {
      url.protocol = 'https:';
      return reply(request, null, 301, { Location: url.href });
    }
    if (env.RATE_LIMITER) {
      const client = request.headers.get('CF-Connecting-IP') ?? 'unknown';
      const { success } = await env.RATE_LIMITER.limit({ key: client });
      if (!success) {
        return reply(request, 'Too many requests', 429, {
          'Retry-After': '60'
        });
      }
    }
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return reply(request, 'Method not allowed', 405, { Allow: 'GET, HEAD' });
    }

    const media = MEDIA.exec(url.pathname);
    const page = PAGE.exec(url.pathname);
    try {
      // Checked on every request, so revoking takes effect at once.
      const film =
        media || page ? await lookup(env, (media ?? page)![1]) : null;
      if (media) {
        const variant = film?.variants[media[2]];
        return variant
          ? await serve(request, env, media[2], variant)
          : reply(request, 'Not found', 404);
      }
      return film
        ? html(request, watchPage(url.origin, page![1], film), 200)
        : html(request, unavailablePage(url.origin), 404);
    } catch (error) {
      // The name only: messages could quote a URL or a query.
      console.error('watch request failed', (error as Error).name);
      return reply(request, 'Unavailable', 503);
    }
  }
};

export default worker;
