import { mkdir, cp, readFile, writeFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
const execute = promisify(execFile);
const base = resolve('.local/december-optimization/adapters');
await mkdir(base, { recursive: true });
const workspace = JSON.parse(await readFile('package.json', 'utf8'));
const version = JSON.parse(await readFile('packages/svelte-imageway/package.json', 'utf8')).version;
const archive = resolve(`.local/pack/svelte-imageway-${version}.tgz`);
const buildNode = (await execute('node', ['--version'])).stdout.trim();
const rows: Record<string, unknown>[] = [];
for (const target of ['static', 'node', 'vercel', 'cloudflare', 'netlify']) {
  const root = join(base, target);
  await mkdir(root, { recursive: true });
  await cp('.local/packed-consumer/src', join(root, 'src'), { recursive: true });
  await cp('.local/packed-consumer/static', join(root, 'static'), { recursive: true }).catch(
    (error) => {
      if (error.code !== 'ENOENT') throw error;
    },
  );
  await cp('.local/packed-consumer/tsconfig.json', join(root, 'tsconfig.json'));
  const adapter = `@sveltejs/adapter-${target}`;
  const pkg = JSON.parse(await readFile('.local/packed-consumer/package.json', 'utf8'));
  pkg.name = 'imageway-adapter-' + target;
  pkg.dependencies['svelte-imageway'] = archive;
  for (const name of Object.keys(pkg.devDependencies))
    if (name.startsWith('@sveltejs/adapter-')) delete pkg.devDependencies[name];
  pkg.devDependencies[adapter] = workspace.devDependencies[adapter];
  await writeFile(join(root, 'package.json'), JSON.stringify(pkg, null, 2) + '\n');
  await writeFile(
    join(root, 'vite.config.ts'),
    `import {defineConfig} from 'vite';import {sveltekit} from '@sveltejs/kit/vite';import {imageway} from 'svelte-imageway/vite';import {imageAdapter} from 'svelte-imageway/kit';import adapter from '${adapter}';export default defineConfig({plugins:[imageway(),sveltekit({adapter:imageAdapter(adapter())})]});\n`,
  );
  const started = performance.now();
  try {
    const install = await execute('bun', ['install'], {
      cwd: root,
      timeout: 120000,
      maxBuffer: 4_000_000,
    });
    await writeFile(join(root, 'install.log'), install.stdout + install.stderr);
    const build = await execute('bun', ['run', 'build'], {
      cwd: root,
      timeout: 120000,
      maxBuffer: 8_000_000,
    });
    await writeFile(join(root, 'build.log'), build.stdout + build.stderr);
    rows.push({
      target,
      adapter,
      version: workspace.devDependencies[adapter],
      build: 'passed',
      durationMs: performance.now() - started,
      runtime: 'not executed',
      deployment: 'not executed',
      scope:
        'Packed package; pre-rendered static image page; no cloud account or billing resource created. Does not validate runtime image transformation on this platform.',
    });
  } catch (error) {
    const failure = error as Error & { stdout?: string; stderr?: string };
    await writeFile(join(root, 'failure.log'), String(failure) + failure.stdout + failure.stderr);
    rows.push({
      target,
      build: 'failed',
      error: failure.message,
      scope: 'No deployment performed.',
    });
  }
  await writeFile(
    join(base, 'report.json'),
    JSON.stringify({ archive, buildNode, rows }, null, 2) + '\n',
  );
}
if (rows.some((row) => row.build !== 'passed')) process.exitCode = 1;
