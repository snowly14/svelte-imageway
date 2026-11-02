import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { cpus, platform, release } from 'node:os';
const [runtime, output] = process.argv.slice(2);
if (!runtime || !output) throw new Error('Pass runtime executable and a new output JSON path.');
const report = {
  measuredAt: new Date().toISOString(),
  cpu: cpus()[0]?.model,
  platform: platform(),
  release: release(),
  runtime,
  protocol:
    'Seven alternating fresh-process copy/view pairs per size. Exact padded/nonzero-offset, empty and shared-memory snapshot checks precede timing. 100 warmups, then construct Response and consume arrayBuffer sequentially, including Fetch snapshot/consumption allocations. Selected ordinary view avoids one explicit copy; shared memory still copies. Full bytes checked outside timing; size and endpoint checksum inside. Peak RSS includes setup/safety checks/warmups and all consumption. Serial workload, background load/thermal state uncontrolled. No HTTP/codec/build claim.',
  rows: [] as Array<Record<string, unknown>>,
};
await mkdir(dirname(resolve(output)), { recursive: true });
await writeFile(output, JSON.stringify(report, null, 2) + '\n', { flag: 'wx' });
for (let pair = 0; pair < 7; pair++)
  for (const [size, iterations] of [
    [16384, 5000],
    [131072, 2000],
    [1048576, 500],
  ])
    for (const variant of pair % 2 ? ['view', 'copy'] : ['copy', 'view']) {
      const row = await new Promise<Record<string, unknown>>((done, reject) => {
        const child = spawn(runtime, [
          'bench/response-body-child.ts',
          variant,
          String(size),
          String(iterations),
        ]);
        let stdout = '',
          stderr = '';
        const timer = setTimeout(() => {
          child.kill('SIGTERM');
          reject(new Error('Body child exceeded deadline.'));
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
      report.rows.push({ pair, ...row });
      await writeFile(output, JSON.stringify(report, null, 2) + '\n');
    }
const median = (values: number[]) => values.sort((a, b) => a - b)[Math.floor(values.length / 2)]!;
for (const size of [16384, 131072, 1048576])
  for (const variant of ['copy', 'view']) {
    const rows = report.rows.filter((row) => row.size === size && row.variant === variant);
    console.log(
      JSON.stringify({
        size,
        variant,
        microsecondsPerBody: median(rows.map((row) => Number(row.microsecondsPerBody))),
        peakRssMiB: median(rows.map((row) => Number(row.peakRssBytes))) / 1048576,
      }),
    );
  }
