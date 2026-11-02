import { spawn } from 'node:child_process';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { cpus, platform, release } from 'node:os';

const [baseline, output] = process.argv.slice(2);
if (!baseline || !output)
  throw new Error('Pass baseline dist/node/processor.js and a new output JSON path.');
const cases = [
  { name: 'small-webp', file: 'chart.png', format: 'webp', iterations: 5000 },
  { name: 'texture-webp', file: 'texture.jpg', format: 'webp', iterations: 1000 },
  { name: 'landscape-png', file: 'landscape.png', format: 'png', iterations: 500 },
];
const report = {
  measuredAt: new Date().toISOString(),
  cpu: cpus()[0]?.model,
  platform: platform(),
  release: release(),
  baseline: resolve(baseline),
  baselineReference: process.env.IMAGEWAY_BENCH_BASELINE_REF,
  protocol:
    'Seven alternating fresh Node process pairs per case/mode; unique empty disk directory per child, cold native encode and 100 single warmups excluded. 960px q75, no preview, prepared sources. Sequential calls or groups of eight same-key callers. Full output digests and metadata must match; disk reload must hit without encoding. Baseline coalesced results are unsafe aliases, so its throughput is NOT an equivalent-ownership control. Peak RSS includes import, first encode, warmups, measured calls and final disk reload. Serial suite; host background load/thermal state uncontrolled. Not HTTP, codec, or build throughput.',
  rows: [] as Array<Record<string, unknown>>,
};
await mkdir(dirname(resolve(output)), { recursive: true });
await writeFile(output, JSON.stringify(report, null, 2) + '\n', { flag: 'wx' });
await mkdir('.local/bench', { recursive: true });
const directory = await mkdtemp(resolve('.local/bench/ownership-'));
const expected = new Map<string, string>();
try {
  for (let pair = 0; pair < 7; pair++)
    for (const test of cases)
      for (const mode of ['single', 'coalesced'])
        for (const variant of pair % 2 ? ['after', 'before'] : ['before', 'after']) {
          const cache = resolve(directory, `${pair}-${test.name}-${mode}-${variant}`);
          const row = await new Promise<Record<string, unknown>>((done, reject) => {
            const child = spawn('node', [
              'bench/ownership-child.ts',
              variant === 'before'
                ? resolve(baseline)
                : resolve('packages/svelte-imageway/dist/node/processor.js'),
              resolve('.local/bench/fixtures', test.file),
              test.format,
              String(test.iterations),
              cache,
              mode,
            ]);
            let stdout = '',
              stderr = '';
            const timer = setTimeout(() => {
              child.kill('SIGTERM');
              reject(new Error('Ownership child exceeded 60 seconds.'));
            }, 60_000);
            child.stdout.on('data', (b) => (stdout += b));
            child.stderr.on('data', (b) => (stderr += b));
            child.once('error', (error) => {
              clearTimeout(timer);
              reject(error);
            });
            child.once('exit', (code) => {
              clearTimeout(timer);
              if (code) reject(new Error(stderr + stdout));
              else
                try {
                  done(JSON.parse(stdout.trim().split('\n').at(-1)!));
                } catch (error) {
                  reject(error);
                }
            });
          });
          const identity = JSON.stringify([row.outputDigest, row.outputBytes, row.metadata]);
          if (expected.has(test.name) && expected.get(test.name) !== identity)
            throw new Error('Output identity differs.');
          expected.set(test.name, identity);
          if (variant === 'after' && (row.distinctResults !== 8 || row.distinctBuffers !== 8))
            throw new Error('Selected processor aliases coalesced results.');
          report.rows.push({ pair, case: test.name, mode, variant, ...row });
          await writeFile(output, JSON.stringify(report, null, 2) + '\n');
        }
} finally {
  await rm(directory, { recursive: true, force: true });
}
const median = (values: number[]) => values.sort((a, b) => a - b)[Math.floor(values.length / 2)]!;
for (const test of cases)
  for (const mode of ['single', 'coalesced'])
    for (const variant of ['before', 'after']) {
      const rows = report.rows.filter(
        (r) => r.case === test.name && r.mode === mode && r.variant === variant,
      );
      console.log(
        JSON.stringify({
          case: test.name,
          mode,
          variant,
          callsPerSecond: median(rows.map((r) => Number(r.callsPerSecond))),
          peakRssMiB: median(rows.map((r) => Number(r.peakRssBytes))) / 1048576,
        }),
      );
    }
