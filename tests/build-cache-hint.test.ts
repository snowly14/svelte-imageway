import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { missingBuildCache } from '../packages/svelte-imageway/src/lib/node/build-cache-hint.js';

it('uses only missing cache paths as a conservative scheduling hint', async () => {
  const root = await mkdtemp(join(tmpdir(), 'imageway-build-hint-'));
  try {
    expect(await missingBuildCache(join(root, 'absent'))).toBe(true);
    const empty = join(root, 'empty');
    await mkdir(empty);
    expect(await missingBuildCache(empty)).toBe(false);
    await writeFile(join(empty, 'a'.repeat(64)), 'not a valid cache payload');
    // Presence never validates the contents or authorizes a cache hit.
    expect(await missingBuildCache(empty)).toBe(false);
    const unknown = join(root, 'unknown');
    await mkdir(unknown);
    for (let i = 0; i < 32; i++) await writeFile(join(unknown, 'partial-' + i), '');
    expect(await missingBuildCache(unknown)).toBe(false);
    const file = join(root, 'file');
    await writeFile(file, '');
    expect(await missingBuildCache(file)).toBe(false);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
