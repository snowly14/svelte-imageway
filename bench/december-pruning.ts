import { mkdir, cp, readFile, writeFile, rm } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { execute, digest } from './photographic/common.ts';
const base = resolve('.local/december-optimization/pruning');
const pkg = join(base, 'package');
await mkdir(pkg, { recursive: true });
await cp('packages/svelte-imageway/dist', join(pkg, 'dist'), { recursive: true });
await cp('packages/svelte-imageway/package.json', join(pkg, 'package.json'));
const file = join(pkg, 'dist/node/processor.js');
let source = await readFile(file, 'utf8');
const first = 'this.metrics.transforms++;';
const second = 'const packed = pack(result);';
if (source.split(first).length !== 2 || source.split(second).length !== 2)
  throw Error('Ambiguous instrumentation');
source = source
  .replace(first, first + ' const diagnosticStart=performance.now();')
  .replace(
    second,
    'console.error("VARIANT_DIAGNOSTIC:"+JSON.stringify({format,width:request.w,awaitMs:performance.now()-diagnosticStart,bytes:result.data.length}));\n' +
      second,
  );
await writeFile(file, source);
const root = resolve('.local/december-optimization/recommended/imageway');
await rm(join(root, 'node_modules/.cache'), { recursive: true, force: true });
const { stdout, stderr } = await execute(
  'node',
  [resolve('bench/thumbhash/client-child.ts'), pkg, root],
  {
    cwd: root,
    env: { ...process.env, IMAGEWAY_CLIENT_DEFAULTS: 'true', IMAGEWAY_CLIENT_ENGINE: 'imageway' },
    timeout: 120000,
    maxBuffer: 4_000_000,
  },
);
const variants = [...stderr.matchAll(/VARIANT_DIAGNOSTIC:(.*)/g)].map((match) =>
  JSON.parse(match[1]!),
);
const emitted = JSON.parse(stdout.trim().split('\n').at(-1)!);
const formatCounts = Object.fromEntries(
  ['avif', 'webp', 'jpeg'].map((format) => [
    format,
    variants.filter((v) => v.format === format).length,
  ]),
);
await writeFile(
  join(base, 'report.json'),
  JSON.stringify(
    {
      protocol:
        'Untimed compiled-copy diagnostics of default 3-photo client+SSR build. Variant counts/bytes recorded before pruning; each await includes queue/overlap and is not CPU or additive wall time. Preview processing is separate. Actual final assets must equal the default measured page.',
      variants,
      formatCounts,
      emitted,
      assetDigest: digest(JSON.stringify(emitted.assets)),
    },
    null,
    2,
  ) + '\n',
);
