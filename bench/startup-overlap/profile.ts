import { cp, mkdir, mkdtemp, readFile, readdir, writeFile } from 'node:fs/promises';
import { resolve, join, dirname } from 'node:path';
import { pathToFileURL } from 'node:url';
import { execute, digest, names, environment } from '../photographic/common.ts';
import { verifyCorpus } from '../lean-preview/corpus.ts';

const [baselineText, outputText] = process.argv.slice(2);
if (!baselineText || !outputText)
  throw new Error('Pass frozen baseline package and fresh output JSON.');
const baseline = resolve(baselineText),
  output = resolve(outputText);
await mkdir(dirname(output), { recursive: true });
const report = {
  environment: await environment(),
  corpus: await verifyCorpus(),
  baseline,
  protocol:
    'Untimed synchronous trace diagnostics, not a performance benchmark. Frozen package copy only: log actual lazy Sharp import await spans (concurrent awaits can share one import), main/worker metadata, encode awaits, Worker construction/online/dispatch/results. No Sharp preload/hook. Separate per-thread files; process.hrtime.bigint shared monotonic clock and relative timestamps. Counts/await spans do not attribute native CPU. 1/4 logical concurrency cold then fresh-process disk-warm, same 24 photos/288,384,480 WebP q75/no preview. Every output digest must match. Trace I/O/preload add observer overhead; do not compare buildMs/RSS as an optimization result.',
  probes: [] as Array<{ file: string; before: string; after: string }>,
  complete: false,
  rows: [] as Array<Record<string, unknown>>,
};
await writeFile(output, JSON.stringify(report, null, 2) + '\n', { flag: 'wx' });
await mkdir('.local/startup-overlap', { recursive: true });
const workspace = await mkdtemp(resolve('.local/startup-overlap/profile-'));
const pkg = join(workspace, 'package');
await mkdir(pkg);
await cp(join(baseline, 'dist'), join(pkg, 'dist'), { recursive: true });
await cp(join(baseline, 'package.json'), join(pkg, 'package.json'));
const probeImport = `import {trace} from ${JSON.stringify(pathToFileURL(resolve('bench/startup-overlap/trace.mjs')).href)};\n`;
async function instrument(file: string, changes: Array<[string, string]>) {
  const path = join(pkg, file),
    original = await readFile(path, 'utf8');
  let source = original;
  for (const [old, next] of changes) {
    if (source.split(old).length !== 2)
      throw new Error('Ambiguous instrumentation target: ' + file);
    source = source.replace(old, next);
  }
  source = probeImport + source;
  await writeFile(path, source);
  report.probes.push({ file, before: digest(original), after: digest(source) });
}
await instrument('dist/node/pipeline.js', [
  [
    "factory = (await import('sharp')).default;",
    "trace('sharp-import-start'); factory = (await import('sharp')).default; trace('sharp-import-end');",
  ],
  [
    'const metadata = await sharp(data, options).metadata();',
    "trace('transform-metadata-start'); const metadata = await sharp(data, options).metadata(); trace('transform-metadata-end');",
  ],
  [
    'const output = await encoded.toBuffer({ resolveWithObject: true });',
    "trace('encode-start', {format,w:request.w}); const output = await encoded.toBuffer({ resolveWithObject: true }); trace('encode-end', {format,w:request.w,bytes:output.data.length});",
  ],
]);
await instrument('dist/vite/index.js', [
  [
    'const metadata = await sharp(source, { limitInputPixels: config.maxPixels }).metadata();',
    "trace('main-metadata-start'); const metadata = await sharp(source, { limitInputPixels: config.maxPixels }).metadata(); trace('main-metadata-end');",
  ],
]);
await instrument('dist/node/build-worker.js', [
  [
    'const value = await transform(task.data, task.request, task.format, task.config, task.preview);',
    "trace('transform-start', {id,w:task.request.w,format:task.format}); const value = await transform(task.data, task.request, task.format, task.config, task.preview); trace('transform-end', {id});",
  ],
]);
let expected: string | undefined;
for (const workers of [1, 4]) {
  const root = join(workspace, 'work-' + workers);
  await mkdir(root);
  for (const name of names) await cp(join('.local/photographic/corpus', name), join(root, name));
  await writeFile(join(root, 'index.html'), '<script type="module" src="/main.js"></script>');
  await writeFile(
    join(root, 'main.js'),
    names
      .map(
        (name, i) =>
          `import p${i} from './${name}?img&w=288;384;480&format=webp&q=75&fit=inside&placeholder=none';console.log(p${i});`,
      )
      .join('\n'),
  );
  for (const cache of ['cold', 'warm']) {
    const directory = join(workspace, `trace-${workers}-${cache}`);
    await mkdir(directory);
    const { stdout } = await execute(
      'node',
      [resolve('bench/build-workers/child.ts'), 'imageway', root, pkg, String(workers)],
      {
        cwd: root,
        timeout: 120000,
        maxBuffer: 2000000,
        env: {
          ...process.env,
          IMAGEWAY_STARTUP_TRACE: directory,
          NODE_OPTIONS: [
            process.env.NODE_OPTIONS ?? '',
            `--import=${pathToFileURL(resolve('bench/startup-overlap/preload.mjs')).href}`,
          ]
            .join(' ')
            .trim(),
        },
      },
    );
    const value = JSON.parse(stdout.trim()) as {
      assets: Array<{ bytes: number; sha256: string }>;
      sharpPreloadedAtStart: boolean;
    };
    if (value.sharpPreloadedAtStart) throw new Error('Diagnostic preloaded Sharp.');
    const identity = digest(
      JSON.stringify(value.assets.map(({ bytes, sha256 }) => ({ bytes, sha256 }))),
    );
    expected ??= identity;
    if (identity !== expected || value.assets.length !== 72)
      throw new Error('Diagnostic changed encoded bytes.');
    const events: Array<{ event: string; ns: string; threadId: number; [key: string]: unknown }> =
      [];
    for (const file of await readdir(directory))
      for (const line of (await readFile(join(directory, file), 'utf8')).trim().split('\n'))
        if (line) events.push(JSON.parse(line));
    events.sort((a, b) => (BigInt(a.ns) < BigInt(b.ns) ? -1 : BigInt(a.ns) > BigInt(b.ns) ? 1 : 0));
    const epoch = BigInt(events[0]!.ns);
    const counts: Record<string, number> = {};
    for (const event of events) {
      const key = `${event.threadId === 0 ? 'main' : 'worker'}:${event.event}`;
      counts[key] = (counts[key] ?? 0) + 1;
    }
    report.rows.push({
      workers,
      cache,
      ...value,
      assetDigest: identity,
      counts,
      events: events.map((event) => ({
        ...event,
        relativeMs: Number(BigInt(event.ns) - epoch) / 1e6,
      })),
    });
    await writeFile(output, JSON.stringify(report, null, 2) + '\n');
  }
}
report.complete = true;
await writeFile(output, JSON.stringify(report, null, 2) + '\n');
console.log(output);
