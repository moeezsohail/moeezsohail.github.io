import assert from 'node:assert/strict';
import { test } from 'node:test';
import { refuseRestricted } from '../../scripts/media/restricted.mjs';

const answer =
  (...hashes) =>
  () => [{ success: true, results: hashes.map((h) => ({ source_sha256: h })) }];

test('public uploads refuse a private export and fail closed', async () => {
  await refuseRestricted(['a'], answer('b'));
  await refuseRestricted(['a'], answer());
  await assert.rejects(refuseRestricted(['a'], answer('a')), /private edition/);
  await assert.rejects(
    refuseRestricted(['a'], () => []),
    /could not check/
  );
  const broken = () => {
    throw new Error('offline');
  };
  await assert.rejects(refuseRestricted(['a'], broken), /offline/);
});
