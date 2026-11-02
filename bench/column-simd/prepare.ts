import { cp, mkdir, readFile, writeFile, chmod } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { execute, digest } from '../photographic/common.ts';

const [baselineText, directoryText, sourceText = 'native/blurhash/lib.rs'] = process.argv.slice(2);
if (!baselineText || !directoryText)
  throw new Error(
    'Pass extracted verified 3.1.10 package and a fresh output directory; optional candidate Rust source.',
  );
const baseline = resolve(baselineText),
  directory = resolve(directoryText);
if (
  digest(await readFile(join(baseline, 'dist/node/blurhash.wasm'))) !==
  '43c6d765406f03968a8f57ce91cbfe5e74179cf7f3abb36398483868ed1c3093'
)
  throw new Error('Unexpected baseline WASM. Use the verified 3.1.10 archive.');
const compiler = (await execute('rustc', ['--version'])).stdout.trim();
if (!compiler.startsWith('rustc 1.99.0 '))
  throw new Error(
    'Requires Rust 1.99.0 and wasm32-unknown-unknown for this contributor experiment.',
  );
await mkdir(directory); // Refuse reuse; no tracked files or old results are overwritten.
for (const variant of ['simd', 'js']) {
  const root = join(directory, variant, 'package');
  await mkdir(root, { recursive: true });
  await cp(join(baseline, 'dist'), join(root, 'dist'), {
    recursive: true,
    errorOnExist: true,
    force: false,
  });
  await cp(join(baseline, 'package.json'), join(root, 'package.json'), {
    errorOnExist: true,
    force: false,
  });
}
const source = await readFile(sourceText);
await writeFile(join(directory, 'lib.rs'), source, { flag: 'wx' });
const artifact = join(directory, 'simd/package/dist/node/blurhash.wasm');
await execute('rustc', [
  join(directory, 'lib.rs'),
  '-D',
  'warnings',
  '--crate-type',
  'cdylib',
  '--edition',
  '2021',
  '--target',
  'wasm32-unknown-unknown',
  '-C',
  'opt-level=3',
  '-C',
  'panic=abort',
  '-C',
  'lto=fat',
  '-C',
  'strip=symbols',
  '-C',
  'link-arg=--initial-memory=65536',
  '-C',
  'link-arg=--max-memory=65536',
  '-C',
  'link-arg=-zstack-size=16384',
  '-o',
  artifact,
]);
await chmod(artifact, 0o644);
if (
  digest(await readFile(artifact)) !==
  'a2c3390cfc090af52d91c075e5e4da100351f608d80b10215ba5bfc5fdc5ef0f'
)
  throw new Error(
    'Candidate differs from the recorded paired-coefficient artifact. Use the matching study source.',
  );
const host = join(directory, 'js/package/dist/node/blurhash.js');
let text = await readFile(host, 'utf8');
const marker = '.then(createBlurhashEncoder)';
if (text.split(marker).length !== 2)
  throw new Error('Unexpected baseline host; refusing an ambiguous control patch.');
text =
  `import {createColumnJS} from ${JSON.stringify(pathToFileURL(resolve('bench/controls/blurhash-column-js.ts')).href)};\n` +
  text.replace(
    marker,
    '.then(createBlurhashEncoder).then(encoder => ({...encoder, encode: createColumnJS()}))',
  );
await writeFile(host, text);
await writeFile(
  join(directory, 'proof.json'),
  JSON.stringify(
    {
      compiler,
      sourceSha256: digest(source),
      candidateSha256: digest(await readFile(artifact)),
      baselineRoot: baseline,
      protocol:
        'Fresh isolated scalar/SIMD and JS projection-control package trees; precompiled fixed-memory WASM for the experiment, JS changes only encode while native colour/display remain unchanged. No tracked source mutation.',
    },
    null,
    2,
  ) + '\n',
  { flag: 'wx' },
);
console.log(directory);
