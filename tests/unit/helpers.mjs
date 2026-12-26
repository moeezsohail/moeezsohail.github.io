// A simulated Worker and private R2 bucket. No Cloudflare account is involved.
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { convertV4MiniflareOptions, Miniflare } from 'miniflare';

const source = stripTypeScriptTypes(
  readFileSync(
    new URL('../../workers/media/src/index.ts', import.meta.url),
    'utf8'
  )
);

export async function simulate({ limit = 1000, ttl = '0' } = {}) {
  const mf = new Miniflare(
    convertV4MiniflareOptions({
      modules: true,
      script: source,
      compatibilityDate: '2026-12-01',
      r2Buckets: ['MEDIA'],
      bindings: {
        ALLOWED_ORIGINS: 'https://moeezsohail.com,http://127.0.0.1:4317',
        INDEX_TTL: ttl
      },
      ratelimits: {
        RATE_LIMITER: { namespace_id: '1', simple: { limit, period: 60 } }
      }
    })
  );
  return { mf, bucket: await mf.getR2Bucket('MEDIA') };
}
