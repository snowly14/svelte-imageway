import { mkdtemp, writeFile, readFile, mkdir, rm, readdir, copyFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve, join } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
const execute = promisify(execFile);
const workspace = JSON.parse(await readFile('package.json', 'utf8'));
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
          vite: workspace.devDependencies.vite,
          '@sveltejs/vite-plugin-svelte': workspace.devDependencies['@sveltejs/vite-plugin-svelte'],
        },
      },
      null,
      2,
    ) + '\n',
  );
  const install = await execute('bun', ['install'], {
    cwd: root,
    timeout: 120000,
    maxBuffer: 4_000_000,
  });
  await writeFile(join(out, 'optional-install.log'), install.stdout + install.stderr);
  // Keep bundler-native optional dependencies; remove only Sharp from this fixture.
  // Establish the absent-package fixture explicitly, only within this isolated app.
  let removedSharpLocations = 0;
  async function removeSharp(directory: string): Promise<void> {
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      const path = join(directory, entry.name);
      if (entry.name === 'sharp') {
        await rm(path, { recursive: true, force: true });
        removedSharpLocations++;
      } else if (entry.isDirectory()) await removeSharp(path);
    }
  }
  await removeSharp(join(root, 'node_modules'));
  await copyFile('examples/components/src/landscape.png', join(root, 'original.png'));
  await writeFile(
    join(root, 'App.svelte'),
    '<script>import {Image} from "svelte-imageway";import original from "./original.png";</script><Image src={original} alt="" unoptimized width={1200} height={800}/>',
  );
  await writeFile(
    join(root, 'main.js'),
    'import {mount} from "svelte";import App from "./App.svelte";mount(App,{target:document.getElementById("app")});',
  );
  await writeFile(
    join(root, 'index.html'),
    '<div id="app"></div><script type="module" src="/main.js"></script>',
  );
  await writeFile(
    join(root, 'server.js'),
    'import {render} from "svelte/server";import App from "./App.svelte";export function page(){return render(App);}',
  );
  await writeFile(
    join(root, 'vite.config.js'),
    'import {defineConfig} from "vite";import {svelte} from "@sveltejs/vite-plugin-svelte";import {imageway} from "svelte-imageway/vite";export default defineConfig({plugins:[imageway(),svelte()],ssr:{noExternal:["svelte-imageway"]}});',
  );
  const clientBuild = await execute('bun', ['run', 'vite', 'build'], {
    cwd: root,
    timeout: 120000,
    maxBuffer: 4_000_000,
  });
  const serverBuild = await execute(
    'bun',
    ['run', 'vite', 'build', '--ssr', 'server.js', '--outDir', 'ssr'],
    { cwd: root, timeout: 120000, maxBuffer: 4_000_000 },
  );
  await writeFile(
    join(out, 'optional-unoptimized-build.log'),
    clientBuild.stdout + clientBuild.stderr + serverBuild.stdout + serverBuild.stderr,
  );
  await writeFile(
    join(out, 'optional-install-behavior.json'),
    JSON.stringify(
      {
        removedSharpLocations,
        note: 'Sharp removed explicitly from the isolated app; bundler-native dependencies remain.',
      },
      null,
      2,
    ),
  );
  await writeFile(
    join(root, 'check.mjs'),
    `import assert from 'node:assert/strict';import {createRequire} from 'node:module';import {loadSharp} from 'svelte-imageway/node';import {imageway} from 'svelte-imageway/vite';const require=createRequire(import.meta.url);assert.throws(()=>require.resolve('sharp'));assert.equal(typeof imageway,'function');const {page}=await import('./ssr/server.js');const rendered=page();assert.match(rendered.body,/<img /);assert.doesNotMatch(rendered.body,/srcset=/);assert.match(rendered.body,/width="1200"/);await assert.rejects(loadSharp(),error=>error.code==='SHARP_MISSING'&&error.status===500&&error.message.includes('bun add sharp'));console.log(JSON.stringify({optionalSharpAbsent:true,unoptimizedClientAndSsrBuild:true,nodeEntryImported:true,viteEntryImported:true,missingCodecError:'SHARP_MISSING',node:process.version}));`,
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
