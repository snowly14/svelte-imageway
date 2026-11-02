import assert from 'node:assert/strict';
import { responseBytes } from '../packages/svelte-imageway/src/lib/kit/body.ts';

const [variant, sizeText, iterationsText] = process.argv.slice(2);
if (variant !== 'copy' && variant !== 'view') throw new Error('Expected copy/view.');
const size = Number(sizeText),
  iterations = Number(iterationsText);
if (!Number.isSafeInteger(size) || size < 0 || !Number.isSafeInteger(iterations) || iterations <= 0)
  throw new Error('Invalid size/iterations.');
const body = variant === 'copy' ? (data: Uint8Array) => new Uint8Array(data) : responseBytes;
// Snapshot, range, empty, pooled and large/shared cases are checked outside timing.
for (const shared of [false, true])
  for (const length of [0, 1, 16, 16_384, 131_072, 1_048_576]) {
    const backing = shared ? new SharedArrayBuffer(length + 64) : new ArrayBuffer(length + 64);
    const storage = new Uint8Array(backing).fill(123);
    const bytes = storage.subarray(31, 31 + length).fill(71);
    const response = new Response(body(bytes));
    storage.fill(0);
    assert.deepEqual(new Uint8Array(await response.arrayBuffer()), new Uint8Array(length).fill(71));
  }
const storage = Buffer.allocUnsafe(size + 64).fill(113);
const bytes = storage.subarray(31, 31 + size);
for (let i = 0; i < size; i++) bytes[i] = (i * 17) & 255;
for (let i = 0; i < 100; i++) await new Response(body(bytes)).arrayBuffer();
let checksum = 0;
const start = performance.now();
for (let i = 0; i < iterations; i++) {
  const result = new Uint8Array(await new Response(body(bytes)).arrayBuffer());
  if (result.byteLength !== size) throw new Error('Length differs.');
  checksum += (result[0] ?? 0) + (result.at(-1) ?? 0) + result.length;
}
const elapsedMs = performance.now() - start;
assert.deepEqual(
  new Uint8Array(await new Response(body(bytes)).arrayBuffer()),
  new Uint8Array(bytes),
);
console.log(
  JSON.stringify({
    variant,
    size,
    iterations,
    elapsedMs,
    microsecondsPerBody: (elapsedMs * 1000) / iterations,
    checksum,
    peakRssBytes: process.resourceUsage().maxRSS * 1024,
    runtime: process.versions.bun ? `Bun ${process.versions.bun}` : process.version,
    snapshotCases: 12,
  }),
);
