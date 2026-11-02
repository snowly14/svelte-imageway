import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import sharp, { type OutputInfo } from 'sharp';
import { digest, names, corpus } from '../photographic/common.ts';

const [root, mode, variant] = process.argv.slice(2) as [string, string, string];
const sources = await Promise.all(names.map((name) => readFile(join(corpus, name))));
let batch: () => string[] | Promise<string>;
let warmups: number, batches: number, initializationMs: number;
if (mode === 'encode') {
  const inputs: Array<{ data: Buffer; info: OutputInfo }> = [];
  for (const source of sources)
    inputs.push(
      await sharp(source)
        .autoOrient()
        .resize({ width: 32, height: 32, fit: 'inside', withoutEnlargement: true })
        .ensureAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true }),
    );
  const start = performance.now();
  const encode =
    variant === 'js'
      ? (await import('../controls/blurhash-column-js.ts')).createColumnJS()
      : (
          await (
            await import(pathToFileURL(join(root, 'dist/node/blurhash.js')).href)
          ).getBlurhashEncoder()
        ).encode;
  initializationMs = performance.now() - start;
  batch = () => inputs.map(({ data, info }) => encode(data, info.width, info.height));
  warmups = 25;
  batches = 5000;
} else {
  const start = performance.now();
  const { placeholder } = await import(pathToFileURL(join(root, 'dist/vite/placeholder.js')).href);
  initializationMs = performance.now() - start;
  batch = async () => {
    const values = [];
    for (const source of sources) values.push(await placeholder(source, mode));
    return JSON.stringify(values);
  };
  warmups = 1;
  batches = 3;
}
const firstStart = performance.now(),
  first = await batch(),
  firstBatchMs = performance.now() - firstStart;
for (let i = 0; i < warmups; i++) await batch();
let checksum = 0;
const cpu = process.cpuUsage(),
  start = performance.now();
for (let i = 0; i < batches; i++) {
  const value = await batch();
  if (typeof value === 'string') checksum += value.length;
  else for (const hash of value) checksum += hash.charCodeAt(15);
}
const elapsedMs = performance.now() - start,
  usage = process.cpuUsage(cpu);
console.log(
  JSON.stringify({
    mode,
    variant,
    operations: batches * 24,
    perOperationMs: elapsedMs / (batches * 24),
    cpuMicrosecondsPerOperation: (usage.user + usage.system) / (batches * 24),
    initializationMs,
    firstBatchMs,
    digest: digest(typeof first === 'string' ? first : JSON.stringify(first)),
    checksum,
    peakRssBytes: process.resourceUsage().maxRSS * 1024,
    runtime: process.versions.bun ? `Bun ${process.versions.bun}` : process.version,
  }),
);
