import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import type { ImageProcessor as Processor } from '../packages/svelte-imageway/dist/node/processor.js';

const [modulePath, file, formatText, iterationsText, directory, mode] = process.argv.slice(2);
if (!modulePath || !file || !directory || !['single', 'coalesced'].includes(mode ?? ''))
  throw new Error(
    'Expected module, source, format, iterations, cache directory, single/coalesced.',
  );
if (formatText !== 'webp' && formatText !== 'png') throw new Error('Unsupported format.');
const { ImageProcessor }: { ImageProcessor: typeof Processor } = await import(
  pathToFileURL(resolve(modulePath)).href
);
const processor = new ImageProcessor({ directory });
const source = processor.prepare(await readFile(file));
const request = { key: 'ownership', w: 960, q: 75 };
const run = () => source.process(request, formatText, undefined, false);
const first = await run();
const outputDigest = createHash('sha256').update(first.data).digest('hex');
// Observe sharing outside timing, without mutating potentially shared old outputs.
const observers = await Promise.all(Array.from({ length: 8 }, run));
const distinctResults = new Set(observers).size;
const distinctBuffers = new Set(observers.map((value) => value.data)).size;
for (const value of observers)
  if (createHash('sha256').update(value.data).digest('hex') !== outputDigest)
    throw new Error('Coalesced output differs.');
for (let i = 0; i < 100; i++) await run();
const iterations = Number(iterationsText);
if (!Number.isSafeInteger(iterations) || iterations <= 0) throw new Error('Invalid iterations.');
let checksum = 0;
const start = performance.now();
for (let i = 0; i < iterations; i++) {
  const values =
    mode === 'single' ? [await run()] : await Promise.all(Array.from({ length: 8 }, run));
  for (const value of values) {
    if (!value.cacheHit) throw new Error('Expected memory hit.');
    checksum += value.data.length + value.data[0]!;
  }
}
const elapsedMs = performance.now() - start;
const disk = new ImageProcessor({ directory });
const loaded = await disk
  .prepare(await readFile(file))
  .process(request, formatText, undefined, false);
if (!loaded.cacheHit || createHash('sha256').update(loaded.data).digest('hex') !== outputDigest)
  throw new Error('Disk reload differs.');
if (processor.metrics.transforms !== 1 || disk.metrics.transforms !== 0)
  throw new Error('Expected one cold encode and no disk re-encode.');
console.log(
  JSON.stringify({
    iterations,
    calls: iterations * (mode === 'single' ? 1 : 8),
    elapsedMs,
    callsPerSecond: (iterations * (mode === 'single' ? 1 : 8) * 1000) / elapsedMs,
    checksum,
    outputDigest,
    outputBytes: first.data.length,
    distinctResults,
    distinctBuffers,
    metadata: {
      width: first.width,
      height: first.height,
      format: first.format,
      dominantColor: first.dominantColor,
      placeholder: first.placeholder,
    },
    peakRssBytes: process.resourceUsage().maxRSS * 1024,
    node: process.version,
  }),
);
