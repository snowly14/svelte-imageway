import { mkdir, cp, writeFile, readFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { execute, environment, summary } from './photographic/common.ts';
const base = resolve('.local/december-optimization/native-global');
const js = join(base, 'js');
await mkdir(js, { recursive: true });
await cp('packages/svelte-imageway/dist', join(js, 'dist'), { recursive: true });
await cp('packages/svelte-imageway/package.json', join(js, 'package.json'));
const entry = join(base, 'control.ts');
await writeFile(
  entry,
  `import {createHistogramControl} from ${JSON.stringify(resolve('bench/improvements/histogram.ts'))};import {createThumbHashControl} from ${JSON.stringify(resolve('bench/thumbhash/control.ts'))};import {createDecodeControl} from ${JSON.stringify(resolve('bench/lean-preview/control.ts'))};import {createPNGBytesControl} from ${JSON.stringify(resolve('bench/controls/png-crc-js.ts'))};import {optimizedJS} from ${JSON.stringify(resolve('bench/preview-js.ts'))};import {createBlurhashDecodeControl} from ${JSON.stringify(resolve('bench/blurhash-display/control.ts'))};const dominantColor=createHistogramControl(),thumbHash=createThumbHashControl(),decodeThumbHash=createDecodeControl(),png=createPNGBytesControl(),encode=optimizedJS(),decodeBlurHash=createBlurhashDecodeControl(true,false);const encoder={dominantColor,thumbHash,decodeThumbHash,encode,decodeBlurHash,thumbHashDataURL:(hash)=>{const {w,h,rgba}=decodeThumbHash(hash);return 'data:image/png;base64,'+Buffer.from(png(w,h,rgba)).toString('base64');}};const ready=Promise.resolve(encoder);export function getBlurhashEncoder(){return ready;}`,
);
const buildStart = performance.now();
await execute(
  'bun',
  [
    'build',
    entry,
    '--target=node',
    '--format=esm',

    '--outfile=' + join(js, 'dist/node/blurhash.js'),
  ],
  { timeout: 30000, maxBuffer: 2_000_000 },
);
const jsBuildMs = performance.now() - buildStart;
const jsBytes = await readFile(join(js, 'dist/node/blurhash.js'));
const wasmBytes = await readFile('packages/svelte-imageway/dist/node/blurhash.wasm');
const wrapperBytes = await readFile('packages/svelte-imageway/dist/node/blurhash.js');
const rows: Record<string, unknown>[] = [];
const report = {
  environment: await environment(),
  protocol:
    'Seven alternating fresh-process optimized-JS/Rust pairs for each full preview strategy over all24 pinned photographs; complete decoded/display JSON must match. JS control is bundled JS (no TS loader), bounded cached histogram/ThumbHash/decode/slicing-by-four PNG/BlurHash and gamma-threshold display controls, fully bundled without a decoder runtime dependency. Same shipped Sharp, policy, fallback and display pipeline. Initialization, first24-photo batch, hot72-photo loop, full-process wall and RSS recorded separately. No browser WASM. Full preview ablation, not an encoder/build leadership claim.',
  size: {
    jsBytes: jsBytes.length,
    jsGzip: gzipSync(jsBytes, { level: 9 }).length,
    jsBuildMs,
    wasmBytes: wasmBytes.length,
    wasmGzip: gzipSync(wasmBytes, { level: 9 }).length,
    wrapperBytes: wrapperBytes.length,
    wrapperGzip: gzipSync(wrapperBytes, { level: 9 }).length,
  },
  rows,
  summary: [] as unknown[],
  complete: false,
};
for (const strategy of ['color', 'lqip', 'blurhash', 'thumbhash']) {
  let expected: string | undefined;
  for (let pair = 0; pair < 7; pair++)
    for (const variant of pair % 2 ? ['rust', 'js'] : ['js', 'rust']) {
      const start = performance.now();
      const { stdout } = await execute(
        'node',
        [
          resolve('bench/improvements/child.ts'),
          'preview',
          variant === 'js' ? js : resolve('packages/svelte-imageway'),
          base,
          strategy,
        ],
        { timeout: 120000, maxBuffer: 2_000_000 },
      );
      const row = JSON.parse(stdout.trim().split('\n').at(-1)!);
      expected ??= row.outputDigest;
      if (expected !== row.outputDigest)
        throw Error('Full optimized-JS/Rust preview mismatch: ' + strategy);
      rows.push({ ...row, strategy, pair, variant, processWallMs: performance.now() - start });
      await writeFile(join(base, 'report.json'), JSON.stringify(report, null, 2) + '\n');
    }
}
report.summary = ['color', 'lqip', 'blurhash', 'thumbhash'].flatMap((strategy) =>
  ['js', 'rust'].map((variant) => {
    const selected = rows.filter((r) => r.strategy === strategy && r.variant === variant);
    return {
      strategy,
      variant,
      perPhotoMs: summary(selected.map((r) => Number(r.perPhotoMs))),
      initializationMs: summary(selected.map((r) => Number(r.initializationMs))),
      firstBatchMs: summary(selected.map((r) => Number(r.firstBatchMs))),
      processWallMs: summary(selected.map((r) => Number(r.processWallMs))),
      peakRssBytes: summary(selected.map((r) => Number(r.peakRssBytes))),
    };
  }),
);
report.complete = true;
await writeFile(join(base, 'report.json'), JSON.stringify(report, null, 2) + '\n');
