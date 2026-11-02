import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve, join } from 'node:path';
import { environment, execute, digest, summary } from '../photographic/common.ts';
import { verifyCorpus } from '../lean-preview/corpus.ts';

const [runtime, baseline, candidate, jsControl, output, scope] = process.argv.slice(2);
if (!runtime || !baseline || !candidate || !jsControl || !output)
  throw new Error(
    'Pass runtime, baseline package, candidate package, JS-control package and new output path; optional encode-only.',
  );
const roots: Record<string, string> = {
  scalar: resolve(baseline),
  simd: resolve(candidate),
  js: resolve(jsControl),
};
const report = {
  environment: await environment(),
  inputs: await verifyCorpus(),
  runtime,
  protocol:
    'Seven rotated/reversed fresh-process sets on all 24 pinned photos. Encode: Sharp <=32x32 RGBA decode outside timer, 25 warm batches then 5000 batches/120000 complete hashes including host checks/copies/FFI/owned strings, checksum consumed. Pure column-JS uses the same converted columns, exact arithmetic and ASCII packer, without FFI/input copy. Init/first batch separate; encode-only JS does not load WASM. Full blurhash: actual Sharp+colour+hash+display pipeline, first24/one warm/72 timed outputs; JS control replaces only encode and retains identical native colour/decode paths. LQIP unchanged scalar/SIMD control. Full digests must match. Peak RSS includes setup/decoding/init/warmup/timing. Suites serialized; host background load/thermal state uncontrolled. Not codec/HTTP/build ranking.',
  artifacts: await Promise.all(
    ['scalar', 'simd'].map(async (variant) => {
      const bytes = await readFile(join(roots[variant]!, 'dist/node/blurhash.wasm'));
      return { variant, bytes: bytes.length, sha256: digest(bytes) };
    }),
  ),
  complete: false,
  rows: [] as Array<Record<string, unknown>>,
};
await mkdir(dirname(resolve(output)), { recursive: true });
await writeFile(output, JSON.stringify(report, null, 2) + '\n', { flag: 'wx' });
const modes = scope === 'encode-only' ? ['encode'] : ['encode', 'blurhash', 'lqip'];
for (const mode of modes)
  for (let round = 0; round < 7; round++) {
    const variants = mode === 'lqip' ? ['scalar', 'simd'] : ['scalar', 'js', 'simd'];
    const order = [
      ...variants.slice(round % variants.length),
      ...variants.slice(0, round % variants.length),
    ];
    if (round % 2) order.reverse();
    for (const variant of order) {
      const { stdout } = await execute(
        runtime,
        [resolve('bench/column-simd/child.ts'), roots[variant]!, mode, variant],
        { timeout: 120000, maxBuffer: 1000000 },
      );
      const row = JSON.parse(stdout.trim()) as Record<string, unknown>;
      if (report.rows.some((r) => r.mode === mode && r.digest !== row.digest))
        throw new Error('Hash/full preview parity differs.');
      report.rows.push({ ...row, round });
      await writeFile(output, JSON.stringify(report, null, 2) + '\n');
    }
  }
report.complete = true;
await writeFile(output, JSON.stringify(report, null, 2) + '\n');
for (const mode of modes)
  for (const variant of mode === 'lqip' ? ['scalar', 'simd'] : ['scalar', 'js', 'simd']) {
    const rows = report.rows.filter((row) => row.mode === mode && row.variant === variant);
    console.log(
      JSON.stringify({
        mode,
        variant,
        microseconds: summary(rows.map((row) => Number(row.perOperationMs) * 1000)),
        peakRssMiB: summary(rows.map((row) => Number(row.peakRssBytes) / 1048576)),
        initializationMs: summary(rows.map((row) => Number(row.initializationMs))),
        firstBatchMs: summary(rows.map((row) => Number(row.firstBatchMs))),
      }),
    );
  }
