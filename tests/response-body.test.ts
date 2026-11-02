import { expect, it } from 'vitest';
import { responseBytes } from '../packages/svelte-imageway/src/lib/kit/body.js';

it.each([false, true])('snapshots exactly the selected body bytes (shared=%s)', async (shared) => {
  for (const size of [0, 1, 16, 16_384, 131_072, 1_048_576]) {
    const backing = shared ? new SharedArrayBuffer(size + 64) : new ArrayBuffer(size + 64);
    const storage = new Uint8Array(backing).fill(123);
    const bytes = storage.subarray(31, 31 + size).fill(71);
    const response = new Response(responseBytes(bytes));
    storage.fill(0);
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(new Uint8Array(size).fill(71));
  }
});

it('snapshots a pooled Buffer without sending bytes outside its view', async () => {
  const backing = Buffer.allocUnsafe(128).fill(123);
  const bytes = backing.subarray(17, 49).fill(71);
  const response = new Response(responseBytes(bytes));
  backing.fill(0);
  expect(new Uint8Array(await response.arrayBuffer())).toEqual(new Uint8Array(32).fill(71));
});
