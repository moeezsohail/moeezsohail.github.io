// Media publishing. Nothing reaches Cloudflare except through `upload` and
// `unpublish` with --env staging or production. See docs/media.md.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import {
  plan,
  readIndex,
  storedBytes,
  unpublish,
  upload,
  verifyLive
} from './catalog.mjs';
import {
  defaultManifest,
  publish,
  readDraft,
  sha256,
  writeManifest
} from './publish.mjs';
import { openStore } from './store.mjs';

const USAGE = `Usage:
  pnpm media plan <folder>                     dry run: encode and list, no network
  pnpm media upload <folder> --env <env> --approve <digest>
  pnpm media unpublish <id> --env <env> [--delete --confirm <id>]
  pnpm media status --env <env>
  pnpm media verify [--base <url>]             check the site's media is served
  pnpm media local <folder>                    write into public/media (placeholders)
<env> is local, staging or production.`;

const preview = fileURLToPath(new URL('../../.media-out', import.meta.url));
const size = (bytes) => `${(bytes / 1e6).toFixed(2)} MB`;

/** Changes whenever a listed source file or any of its details change. */
function digestOf({ items }) {
  const content = items.map(({ path, track, ...item }) => ({
    ...item,
    source: sha256(readFileSync(path)),
    track
  }));
  return sha256(JSON.stringify(content)).slice(0, 12);
}

async function planned(folder) {
  const draft = readDraft(folder);
  const result = await plan(draft, digestOf(draft));
  // Copies for a human to look through before approving.
  rmSync(preview, { recursive: true, force: true });
  for (const file of result.files) {
    mkdirSync(resolve(preview, file.key, '..'), { recursive: true });
    writeFileSync(join(preview, file.key), file.body);
  }
  let total = 0;
  for (const file of result.files) {
    total += file.body.length;
    console.log(`  ${file.key}  ${size(file.body.length)}`);
  }
  console.log(`${result.files.length} files, ${size(total)}, in .media-out/`);
  console.log(`Digest: ${result.digest}`);
  return result;
}

export async function main(argv) {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      env: { type: 'string' },
      approve: { type: 'string' },
      confirm: { type: 'string' },
      base: { type: 'string' },
      manifest: { type: 'string' },
      delete: { type: 'boolean' }
    }
  });
  const [command, target] = positionals;
  const manifestPath = resolve(values.manifest ?? defaultManifest);
  const needs = (value, name) => {
    if (!value) throw new Error(`${name} is required\n${USAGE}`);
    return value;
  };
  const withStore = async (work) => {
    const store = await openStore(needs(values.env, '--env'));
    try {
      return await work(store);
    } finally {
      await store.close();
    }
  };

  if (command === 'local') {
    console.log((await publish(needs(target, 'folder'))).join('\n'));
  } else if (command === 'plan') {
    await planned(needs(target, 'folder'));
    console.log('Nothing was uploaded.');
  } else if (command === 'upload') {
    needs(values.env, '--env');
    const result = await planned(needs(target, 'folder'));
    if (values.env !== 'local' && values.approve !== result.digest) {
      throw new Error(
        `Not uploaded. Review .media-out/, then pass --approve ${result.digest}`
      );
    }
    const done = await withStore((store) => upload(store, result));
    writeManifest(manifestPath, result.assets);
    console.log(
      `Uploaded ${done.uploaded}, already stored ${done.skipped}. Manifest updated.`
    );
    if (values.env !== 'production') {
      console.log('Do not commit that manifest: production lacks these files.');
    }
  } else if (command === 'unpublish') {
    const id = needs(target, 'id');
    if (values.delete && values.confirm !== id) {
      throw new Error(`Deleting is permanent: add --confirm ${id}`);
    }
    const done = await withStore((store) =>
      unpublish(store, id, { remove: values.delete })
    );
    writeManifest(manifestPath, [], [id]);
    console.log(
      `${id} is no longer served${values.delete ? `; ${done.deleted} objects deleted` : ' (objects kept)'}. Commit the manifest and redeploy.`
    );
  } else if (command === 'status') {
    const { index } = await withStore(readIndex);
    for (const [id, asset] of Object.entries(index.assets)) {
      const bytes = storedBytes({ assets: { [id]: asset } });
      console.log(
        `  ${asset.published ? 'published' : 'hidden   '}  ${id}  ${size(bytes)}`
      );
    }
    console.log(`Stored: ${size(storedBytes(index))} of the 9000 MB budget`);
  } else if (command === 'verify') {
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
    const result = await verifyLive(
      manifest,
      values.base ?? process.env.NEXT_PUBLIC_MEDIA_BASE_URL
    );
    if (result.missing.length) {
      throw new Error(`Not served:\n${result.missing.join('\n')}`);
    }
    console.log(`Checked ${result.checked} media host files.`);
  } else {
    throw new Error(USAGE);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
}
