// Where objects go. The same small interface covers the local simulator (an R2
// binding) and Cloudflare (the S3 API). `put` returns false, changing nothing,
// when a condition is not met.
import { execFileSync } from 'node:child_process';
import { AwsClient } from 'aws4fetch';

export const BUCKETS = {
  staging: 'portfolio-media-staging',
  production: 'portfolio-media-prod'
};

export function bindingStore(bucket) {
  return {
    async head(key) {
      const object = await bucket.head(key);
      return object ? { size: object.size } : null;
    },
    async read(key) {
      const object = await bucket.get(key);
      return object
        ? { text: await object.text(), etag: object.httpEtag }
        : null;
    },
    async put(key, body, { type, etag, create } = {}) {
      const onlyIf = create
        ? new Headers({ 'If-None-Match': '*' })
        : etag
          ? new Headers({ 'If-Match': etag })
          : undefined;
      const result = await bucket.put(key, body, {
        onlyIf,
        httpMetadata: { contentType: type }
      });
      return result !== null;
    },
    delete: (key) => bucket.delete(key)
  };
}

export function s3Store(
  { accountId, bucket, accessKeyId, secretAccessKey },
  send
) {
  const client = new AwsClient({
    accessKeyId,
    secretAccessKey,
    service: 's3',
    region: 'auto'
  });
  const base = `https://${accountId}.r2.cloudflarestorage.com/${bucket}`;
  const request = async (method, key, init = {}) => {
    const signed = await client.sign(`${base}/${key}`, { method, ...init });
    return (send ?? fetch)(signed);
  };
  // Error bodies can echo identifiers, so only the status is reported.
  const failed = (method, key, response) =>
    new Error(`${method} ${key} failed with status ${response.status}`);

  return {
    async head(key) {
      const response = await request('HEAD', key);
      if (response.status === 404) return null;
      if (!response.ok) throw failed('HEAD', key, response);
      return { size: Number(response.headers.get('Content-Length')) };
    },
    async read(key) {
      const response = await request('GET', key);
      if (response.status === 404) return null;
      if (!response.ok) throw failed('GET', key, response);
      return {
        text: await response.text(),
        // R2 marks the tag weak when it compresses the response, then refuses
        // that form in If-Match. The tag itself is unchanged.
        etag: response.headers.get('ETag')?.replace(/^W\//, '')
      };
    },
    async put(key, body, { type, etag, create } = {}) {
      const headers = { 'Content-Type': type };
      if (create) headers['If-None-Match'] = '*';
      else if (etag) headers['If-Match'] = etag;
      const response = await request('PUT', key, { body, headers });
      if (response.status === 412) return false;
      if (!response.ok) throw failed('PUT', key, response);
      return true;
    },
    async delete(key) {
      const response = await request('DELETE', key);
      if (!response.ok && response.status !== 404) {
        throw failed('DELETE', key, response);
      }
    }
  };
}

/** Reads one value from the macOS Keychain; the secret is never in argv. */
function keychain(service, account) {
  try {
    return execFileSync(
      'security',
      ['find-generic-password', '-s', service, '-a', account, '-w'],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }
    ).trim();
  } catch {
    return undefined;
  }
}

export function credentials(env, variables = process.env) {
  const service = `portfolio-media-${env}`;
  const read = (name, account) => variables[name] ?? keychain(service, account);
  const found = {
    accountId: read('R2_ACCOUNT_ID', 'account-id'),
    accessKeyId: read('R2_ACCESS_KEY_ID', 'access-key-id'),
    secretAccessKey: read('R2_SECRET_ACCESS_KEY', 'secret-access-key'),
    bucket: BUCKETS[env]
  };
  if (!found.accountId || !found.accessKeyId || !found.secretAccessKey) {
    throw new Error(
      `No credentials for ${env}. Add them to the Keychain service "${service}" (see docs/media-deployment.md).`
    );
  }
  return found;
}

/** Opens a store for `local`, `staging` or `production`. */
export async function openStore(env) {
  if (env === 'local') {
    // The same on-disk bucket that `pnpm media:worker` serves.
    const { getPlatformProxy } = await import('wrangler');
    const proxy = await getPlatformProxy({
      configPath: new URL(
        '../../workers/media/wrangler.local.jsonc',
        import.meta.url
      ).pathname,
      persist: {
        path: new URL('../../workers/media/.wrangler/state/v3', import.meta.url)
          .pathname
      },
      remoteBindings: false
    });
    return { ...bindingStore(proxy.env.MEDIA), close: () => proxy.dispose() };
  }
  if (!BUCKETS[env]) {
    throw new Error('--env must be local, staging or production');
  }
  return { ...s3Store(credentials(env)), close: async () => {} };
}
