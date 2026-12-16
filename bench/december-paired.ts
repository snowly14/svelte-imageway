import { cp, mkdir, rm, writeFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { execute, summary, environment, names, digest } from './photographic/common.ts';
import { verifyCorpus } from './lean-preview/corpus.ts';
const base = resolve('.local/december-optimization');
const output = resolve(process.env.IMAGEWAY_PAIRED_OUTPUT ?? join(base, 'paired.json'));
await mkdir(base, { recursive: true });
const baselinePackage = resolve(process.env.IMAGEWAY_PAIRED_BASELINE ?? join(base, 'baseline'));
const report = {
  baselinePackage,
  baselineProcessingRevision: (
    await import(pathToFileURL(join(baselinePackage, 'dist/version.js')).href)
  ).PIPELINE_REVISION,
  candidateProcessingRevision: (
    await import(pathToFileURL(resolve('packages/svelte-imageway/dist/version.js')).href)
  ).PIPELINE_REVISION,
  environment: await environment(),
  corpus: await verifyCorpus(),
  protocol:
    'Seven alternating paired rounds; 24 pinned photos; 288/384/480 WebP q75 fit inside no preview. Fresh Node processes. Cold tool cache removed; warm disk; invalidation changes one source pixel and re-encodes that source. All encoded-byte multisets checked baseline/candidate by phase. OS cache not flushed. Internal timer includes tool import, full process wall separate.',
  complete: false,
  rows: [] as Record<string, unknown>[],
  summary: [] as unknown[],
};
const expected = new Map<string, string>();
for (let round = 0; round < 7; round++) {
  for (const variant of round % 2 ? ['after', 'before'] : ['before', 'after']) {
    const root = join(base, 'work', variant);
    await mkdir(root, { recursive: true });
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
    await rm(join(root, 'node_modules/.cache'), { recursive: true, force: true });
    for (const cache of ['cold', 'warm', 'invalidation']) {
      if (cache === 'invalidation') {
        const sharp = (await import('sharp')).default;
        const { data, info } = await sharp(join('.local/photographic/corpus', names[0]!))
          .raw()
          .toBuffer({ resolveWithObject: true });
        data[0] = data[0]! ^ 255;
        await sharp(data, { raw: info }).png().toFile(join(root, names[0]!));
      }
      const started = performance.now();
      const { stdout } = await execute(
        'node',
        [
          resolve('bench/photographic/build-child.ts'),
          'imageway',
          root,
          resolve(
            variant === 'before'
              ? (process.env.IMAGEWAY_PAIRED_BASELINE ?? join(base, 'baseline'))
              : 'packages/svelte-imageway',
          ),
        ],
        { cwd: root, maxBuffer: 4_000_000, timeout: 120000 },
      );
      const result = JSON.parse(stdout.trim().split('\n').at(-1)!);
      const identity = digest(
        JSON.stringify(
          result.assets.map((a: { sha256: string; bytes: number }) => ({
            sha256: a.sha256,
            bytes: a.bytes,
          })),
        ),
      );
      if (expected.has(cache) && expected.get(cache) !== identity)
        throw Error('Encoded bytes differ: ' + cache);
      expected.set(cache, identity);
      report.rows.push({
        round,
        variant,
        cache,
        processWallMs: performance.now() - started,
        ...result,
        identity,
      });
      await writeFile(output, JSON.stringify(report, null, 2) + '\n');
    }
  }
}
report.summary = ['before', 'after'].flatMap((variant) =>
  ['cold', 'warm', 'invalidation'].map((cache) => {
    const rows = report.rows.filter((row) => row.variant === variant && row.cache === cache);
    return {
      variant,
      cache,
      buildMs: summary(rows.map((row) => Number(row.buildMs))),
      processWallMs: summary(rows.map((row) => Number(row.processWallMs))),
      peakRssBytes: summary(rows.map((row) => Number(row.peakRssBytes))),
    };
  }),
);
report.complete = true;
await writeFile(output, JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify(report.summary, null, 2));
