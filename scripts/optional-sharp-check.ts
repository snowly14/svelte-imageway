import { mkdtemp, writeFile, readFile, mkdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve, join } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
const execute = promisify(execFile);
const version = JSON.parse(await readFile('packages/svelte-imageway/package.json', 'utf8')).version;
const root = await mkdtemp(join(tmpdir(), 'imageway-optional-'));
const out = resolve('.local/december-optimization');
await mkdir(out, { recursive: true });
try {
  await writeFile(
    join(root, 'package.json'),
    JSON.stringify(
      {
        name: 'imageway-without-sharp',
        private: true,
        type: 'module',
        dependencies: {
          'svelte-imageway': resolve(`.local/pack/svelte-imageway-${version}.tgz`),
          svelte: '5.57.2',
        },
      },
      null,
      2,
    ) + '\n',
  );
  const install = await execute('bun', ['install', '--omit=optional'], {
    cwd: root,
    timeout: 120000,
    maxBuffer: 4_000_000,
  });
  await writeFile(join(out, 'optional-install.log'), install.stdout + install.stderr);
  await writeFile(
    join(root, 'check.mjs'),
    `import assert from 'node:assert/strict';import {createRequire} from 'node:module';import {loadSharp} from 'svelte-imageway/node';import {imageway} from 'svelte-imageway/vite';const require=createRequire(import.meta.url);assert.throws(()=>require.resolve('sharp'));assert.equal(typeof imageway,'function');await assert.rejects(loadSharp(),error=>error.code==='SHARP_MISSING'&&error.status===500&&error.message.includes('bun add sharp'));console.log(JSON.stringify({optionalSharpAbsent:true,nodeEntryImported:true,viteEntryImported:true,missingCodecError:'SHARP_MISSING',node:process.version}));`,
  );
  const result = await execute('node', ['check.mjs'], {
    cwd: root,
    timeout: 30000,
    maxBuffer: 1_000_000,
  });
  await writeFile(join(out, 'optional-sharp.json'), result.stdout);
  process.stdout.write(result.stdout);
} finally {
  await rm(root, { recursive: true, force: true });
}
