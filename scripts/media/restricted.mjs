// Stops a film that is shared privately from being published by mistake.
// Private sharing lives in its own repository (media-studio). This one
// read-only query, run with your `wrangler login`, is all the two share.
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));

function queryPrivate() {
  const out = execFileSync(
    `${root}node_modules/.bin/wrangler`,
    [
      ...['d1', 'execute', 'portfolio-watch', '--remote', '--json'],
      ...['--command', 'SELECT source_sha256 FROM editions']
    ],
    { cwd: root, encoding: 'utf8' }
  );
  return JSON.parse(out);
}

/** Fails closed: an unreadable answer stops the upload. */
export async function refuseRestricted(sources, query = queryPrivate) {
  const [answer] = await query();
  if (!answer?.success || !Array.isArray(answer.results)) {
    throw new Error('Not uploaded: could not check for private editions');
  }
  const restricted = answer.results.map((row) => row.source_sha256);
  if (sources.some((hash) => restricted.includes(hash))) {
    throw new Error(
      'Not uploaded: one of these exports is a private edition. Publish a separate public export.'
    );
  }
}
