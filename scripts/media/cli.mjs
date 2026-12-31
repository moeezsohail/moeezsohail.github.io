// Media publishing. Nothing reaches Cloudflare except through `upload` and
// `unpublish` with --env staging or production. See docs/media.md.
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import {
  loadPlan,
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
  writeManifest
} from './publish.mjs';
import { privateCommand, refuseRestricted } from './private-cli.mjs';
import { openStore } from './store.mjs';

const USAGE = `Usage:
  pnpm media plan <folder>                     dry run: encode and list, no network
  pnpm media upload --env staging|production --approve <digest>
                                               send what plan wrote, unchanged
  pnpm media upload <folder> --env local       plan and upload to the simulator
  pnpm media unpublish <id> --env <env> [--delete --confirm <id>]
  pnpm media status --env <env>
  pnpm media verify [--base <url>]             check the site's media is served
  pnpm media local <folder>                    write into public/media (placeholders)
<env> is local, staging or production.

Private sharing (--env production unless --env local; see docs/private-sharing.md):
  pnpm media private plan <spec.json>          encode for review, no network
  pnpm media private upload <spec.json> --approve <digest>
  pnpm media private visibility <film/edition> unlisted|private
  pnpm media private delete <film/edition> --confirm <film/edition>
  pnpm media private status
  pnpm media share create <film/edition> [--label <name>] [--expires 30d]
  pnpm media share list
  pnpm media share revoke <link-id>`;

const fromRoot = (path) =>
  fileURLToPath(new URL(`../../${path}`, import.meta.url));
const size = (bytes) => `${(bytes / 1e6).toFixed(2)} MB`;

// Staging never edits the manifest the live site is built from.
const manifestFor = (env) =>
  env === 'staging' ? fromRoot('.media-staging.json') : defaultManifest;

async function planned(folder, directory) {
  const result = await plan(readDraft(folder), directory);
  let total = 0;
  for (const file of result.files) {
    total += file.body.length;
    console.log(`  ${file.key}  ${size(file.body.length)}`);
  }
  console.log(`${result.files.length} files, ${size(total)}, in ${directory}/`);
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
      label: { type: 'string' },
      expires: { type: 'string' },
      out: { type: 'string' },
      delete: { type: 'boolean' }
    }
  });
  const [command, target] = positionals;
  const manifestPath = resolve(values.manifest ?? manifestFor(values.env));
  const directory = resolve(values.out ?? fromRoot('.media-out'));
  const needs = (value, name) => {
    if (!value) throw new Error(`${name} is required\n${USAGE}`);
    return value;
  };
  // Only a production change alters what the repository should contain.
  const record = (built, removed) => {
    const prune = values.env === 'production';
    const gone = writeManifest(manifestPath, built, removed, prune);
    if (gone.length) {
      console.log(
        `Removed ${gone.length} replaced placeholder files; commit that too.`
      );
    }
  };
  const withStore = async (work) => {
    const store = await openStore(needs(values.env, '--env'));
    try {
      return await work(store);
    } finally {
      await store.close();
    }
  };

  if (command === 'private' || command === 'share') {
    await privateCommand(positionals, values, USAGE);
  } else if (command === 'local') {
    console.log((await publish(needs(target, 'folder'))).join('\n'));
  } else if (command === 'plan') {
    await planned(needs(target, 'folder'), directory);
    console.log('Nothing was uploaded.');
  } else if (command === 'upload') {
    const env = needs(values.env, '--env');
    let result;
    if (env === 'local') {
      result = target ? await planned(target, directory) : loadPlan(directory);
    } else {
      if (target) {
        throw new Error(
          'Not uploaded. Run plan, review the files, then upload without a folder'
        );
      }
      result = loadPlan(directory);
      if (values.approve !== result.digest) {
        throw new Error(
          `Not uploaded. Review ${directory}/, then pass --approve ${result.digest}`
        );
      }
    }
    if (env === 'production') await refuseRestricted(result.sources);
    const done = await withStore((store) => upload(store, result));
    record(result.assets);
    console.log(
      `Uploaded ${done.uploaded}, already stored ${done.skipped}. Manifest updated.`
    );
    if (values.env === 'local') {
      console.log('Do not commit that manifest: production lacks these files.');
    }
  } else if (command === 'unpublish') {
    const id = needs(target, 'id');
    if (values.delete && values.confirm !== id) {
      throw new Error(`Deleting is permanent: add --confirm ${id}`);
    }
    // Committed placeholders were never uploaded: only the site lists them.
    const listed = existsSync(manifestPath)
      ? JSON.parse(readFileSync(manifestPath, 'utf8')).assets
      : [];
    if (
      values.env === 'production' &&
      listed.some((asset) => asset.id === id && asset.placeholder)
    ) {
      record([], [id]);
      console.log(`Removed placeholder ${id}. Commit the changes.`);
      return;
    }
    const done = await withStore((store) =>
      unpublish(store, id, { remove: values.delete })
    );
    record([], [id]);
    if (done.unfinished) {
      console.log(
        `${done.unfinished} files came from an upload that never finished and stay tracked. When no upload is running, run this command again.`
      );
    }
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
