import { cp, mkdir, readFile, writeFile, rm } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { execute, digest, names } from './photographic/common.ts';
const base = resolve('.local/december-optimization/retention-proof');
await mkdir(base, { recursive: true });
const canonicalRoot = resolve('.local/december-optimization/work/before');
for (const name of names)
  await cp(join('.local/photographic/corpus', name), join(canonicalRoot, name));
const rows = [];
let expected: string | undefined;
for (const variant of ['before', 'after']) {
  const pkg = join(base, variant);
  await mkdir(pkg, { recursive: true });
  const source = resolve(
    variant === 'before' ? '.local/december-optimization/baseline' : 'packages/svelte-imageway',
  );
  await cp(join(source, 'dist'), join(pkg, 'dist'), { recursive: true });
  await cp(join(source, 'package.json'), join(pkg, 'package.json'));
  const file = join(pkg, 'dist/node/processor.js');
  let text = await readFile(file, 'utf8');
  const needle = '// The cache owns this copy;';
  if (text.split(needle).length !== 2) throw Error('Ambiguous instrumentation');
  text = text.replace(
    needle,
    'console.error("RETAINED_COPY:" + value.data.length);\n        ' + needle,
  );
  await writeFile(file, text);
  const root = resolve('.local/december-optimization/work/before');
  await rm(join(root, 'node_modules/.cache'), { recursive: true, force: true });
  for (const cache of ['cold', 'warm']) {
    const { stdout, stderr } = await execute(
      'node',
      [resolve('bench/photographic/build-child.ts'), 'imageway', root, pkg],
      { cwd: root, timeout: 120000, maxBuffer: 4_000_000 },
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
    expected ??= identity;
    if (identity !== expected) throw Error('Retained-copy proof changed outputs');
    const sizes = [...stderr.matchAll(/RETAINED_COPY:(\d+)/g)].map((m) => Number(m[1]));
    rows.push({
      variant,
      cache,
      identity,
      copies: sizes.length,
      retainedEncodedBytes: sizes.reduce((a, b) => a + b, 0),
    });
  }
}
await writeFile(
  join(base, 'report.json'),
  JSON.stringify(
    {
      protocol:
        'Untimed compiled-copy instrumentation. Counts only post-budget-check copies into processor memory cache. Same output digest required. Observer overhead excluded from all performance claims.',
      rows,
    },
    null,
    2,
  ) + '\n',
);
