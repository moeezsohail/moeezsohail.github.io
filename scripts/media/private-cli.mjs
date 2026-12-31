// The `private` and `share` commands. The work itself is in private.mjs.
import {
  createLink,
  deleteEdition,
  listEditions,
  listLinks,
  loadPrivatePlan,
  openPrivate,
  planPrivate,
  readSpec,
  restrictedSources,
  revokeLink,
  setVisibility,
  uploadPrivate
} from './private.mjs';

const size = (bytes) => `${(bytes / 1e6).toFixed(2)} MB`;

async function withPrivate(env, work) {
  const store = await openPrivate(env);
  try {
    return await work(store);
  } finally {
    await store.close();
  }
}

/** Stops a restricted film's export being published to the public bucket. */
export async function refuseRestricted(sources) {
  const restricted = await withPrivate('production', ({ db }) =>
    restrictedSources(db)
  );
  if (sources.some((hash) => restricted.includes(hash))) {
    throw new Error(
      'Not uploaded: one of these exports is a private edition. Publish a separate public export.'
    );
  }
}

export async function privateCommand(positionals, values, usage) {
  const [group, action, target, extra] = positionals;
  const env = values.env ?? 'production';
  const needs = (value) => {
    if (!value) throw new Error(usage);
    return value;
  };
  const inStore = (work) => withPrivate(env, work);

  if (group === 'private' && action === 'plan') {
    const spec = readSpec(needs(target));
    const plan = await planPrivate(spec);
    for (const [name, variant] of Object.entries(plan.variants)) {
      console.log(`  ${name}  ${size(variant.size)}`);
    }
    console.log(`In ${spec.directory}/. Nothing was uploaded.`);
    console.log(`Digest: ${plan.digest}`);
  } else if (group === 'private' && action === 'upload') {
    const spec = readSpec(needs(target));
    const plan = await loadPrivatePlan(spec);
    if (values.approve !== plan.digest) {
      throw new Error(
        `Not uploaded. Review ${spec.directory}/, then pass --approve ${plan.digest}`
      );
    }
    const done = await inStore((store) => uploadPrivate(store, spec, plan));
    console.log(
      `${done.replaced ? 'Replaced' : 'Uploaded'} ${plan.id} (${size(done.bytes)}), unlisted.`
    );
  } else if (group === 'private' && action === 'visibility') {
    await inStore((store) => setVisibility(store, needs(target), needs(extra)));
    console.log(`${target} is now ${extra}.`);
  } else if (group === 'private' && action === 'delete') {
    if (values.confirm !== needs(target)) {
      throw new Error(`Deleting is permanent: add --confirm ${target}`);
    }
    await inStore((store) => deleteEdition(store, target));
    console.log(`Deleted ${target}, its links and its files.`);
  } else if (group === 'private' && action === 'status') {
    for (const row of await inStore(listEditions)) {
      const bytes = Object.values(JSON.parse(row.variants)).reduce(
        (sum, variant) => sum + variant.size,
        0
      );
      console.log(`  ${row.visibility.padEnd(8)}  ${row.id}  ${size(bytes)}`);
    }
  } else if (group === 'share' && action === 'create') {
    const link = await inStore((store) =>
      createLink(store, needs(target), values)
    );
    console.log(`Link ${link.id}. Shown once, so copy it now:\n${link.url}`);
  } else if (group === 'share' && action === 'list') {
    for (const link of await inStore(listLinks)) {
      const state = link.revoked_at
        ? 'revoked'
        : link.expires_at && link.expires_at <= new Date().toISOString()
          ? 'expired'
          : 'active';
      console.log(
        `  ${link.id}  ${state.padEnd(7)}  ${link.edition_id}  ${link.label}${link.expires_at ? `  until ${link.expires_at}` : ''}`
      );
    }
  } else if (group === 'share' && action === 'revoke') {
    await inStore((store) => revokeLink(store, needs(target)));
    console.log(`Revoked ${target}.`);
  } else {
    throw new Error(usage);
  }
}
