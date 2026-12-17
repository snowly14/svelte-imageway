import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { randomUUID } from 'node:crypto';
import sharp from 'sharp';

const exec = promisify(execFile);
const root = resolve('.local/docker-validation');
await mkdir(root, { recursive: true });
const rows: Record<string, unknown>[] = [];
async function docker(...args: string[]) {
  return (await exec('docker', args, { maxBuffer: 8_000_000, timeout: 600_000 })).stdout;
}
function assert(value: unknown, message: string): asserts value {
  if (!value) throw new Error(message);
}
for (const kind of ['canonical', 'generated'] as const) {
  const suffix = randomUUID().slice(0, 8);
  const name = `imageway-smoke-${suffix}`;
  const tag = `${name}:test`;
  const volume = `${name}-cache`;
  const directory = join(root, kind);
  await mkdir(directory, { recursive: true });
  let context = resolve('.');
  let dockerfile = 'packages/edge/Dockerfile';
  if (kind === 'generated') {
    await exec('node', [
      'packages/svelte-imageway/dist/cli/index.js',
      'deploy',
      'docker',
      '--output',
      directory,
    ]);
    context = directory;
    dockerfile = join(directory, 'Dockerfile');
  }
  try {
    await writeFile(
      join(directory, 'build.log'),
      await docker('build', '-t', tag, '-f', dockerfile, context),
    );
    await docker('volume', 'create', volume);
    await docker(
      'run',
      '-d',
      '--name',
      name,
      '--init',
      '--read-only',
      '--cap-drop=ALL',
      '--security-opt=no-new-privileges:true',
      '--tmpfs',
      '/tmp:rw,noexec,nosuid',
      '--memory=1g',
      '--pids-limit=128',
      '-p',
      '127.0.0.1:8788:3000',
      '-e',
      'IMAGEWAY_PUBLIC_SOURCES=true',
      '-v',
      `${resolve('examples/node/static')}:/sources:ro`,
      '-v',
      `${volume}:/cache`,
      tag,
    );
    const base = 'http://127.0.0.1:8788';
    async function ready() {
      for (let attempt = 0; attempt < 120; attempt++) {
        try {
          if ((await fetch(base + '/health')).ok) return;
        } catch {
          /* Startup only. */
        }
        await new Promise((done) => setTimeout(done, 250));
      }
      throw new Error(`${kind}: container health endpoint never became ready.`);
    }
    await ready();
    const url = base + '/_img/v1?key=source.png&preset=card&w=640&format=webp';
    const response = await fetch(url);
    assert(response.status === 200, `${kind}: transform returned ${response.status}.`);
    const bytes = Buffer.from(await response.arrayBuffer());
    const metadata = await sharp(bytes).metadata();
    assert(
      metadata.format === 'webp' && metadata.width === 640,
      `${kind}: incorrect encoded output.`,
    );
    assert((await fetch(url)).headers.get('x-imageway-cache') === 'HIT', `${kind}: cache miss.`);
    assert(
      (await fetch(url, { headers: { 'If-None-Match': response.headers.get('etag')! } })).status ===
        304,
      `${kind}: conditional GET failed.`,
    );
    const head = await fetch(url, { method: 'HEAD' });
    assert(
      head.status === 200 && (await head.arrayBuffer()).byteLength === 0,
      `${kind}: HEAD failed.`,
    );
    assert((await fetch(base + '/metrics')).status === 403, `${kind}: metrics exposed.`);
    assert(
      (await fetch(base + '/_img/v1?key=..%2Fsecret&preset=card')).status >= 400,
      `${kind}: traversal accepted.`,
    );
    assert(
      (await fetch(base + '/_img/v1?url=https%3A%2F%2F169.254.169.254%2Flatest&preset=card'))
        .status === 403,
      `${kind}: disallowed proxy accepted.`,
    );
    const runtime = JSON.parse(
      await docker(
        'exec',
        name,
        'node',
        '-e',
        "console.log(JSON.stringify({node:process.version,uid:process.getuid(),sharp:require('sharp').versions}))",
      ),
    );
    assert(runtime.uid !== 0, `${kind}: container runs as root.`);
    await docker('restart', name);
    await ready();
    const persisted = await fetch(url);
    assert(
      persisted.headers.get('x-imageway-cache') === 'HIT',
      `${kind}: persistent cache not reused after restart.`,
    );
    assert(
      Buffer.from(await persisted.arrayBuffer()).equals(bytes),
      `${kind}: persisted output changed.`,
    );
    rows.push({
      kind,
      runtime,
      width: metadata.width,
      height: metadata.height,
      format: metadata.format,
      bytes: bytes.length,
      persistentCacheAfterRestart: true,
      conditional: 304,
      headEmpty: true,
      securityChecks: true,
      nonRoot: true,
      readOnly: true,
    });
  } finally {
    await writeFile(
      join(directory, 'container.log'),
      await docker('logs', name).catch(() => 'Container not started.'),
    );
    await docker('rm', '-f', name).catch(() => {});
    await docker('volume', 'rm', volume).catch(() => {});
    await docker('image', 'rm', tag).catch(() => {});
    await writeFile(
      join(root, 'report.json'),
      JSON.stringify(
        {
          measuredAt: new Date().toISOString(),
          packageVersion: JSON.parse(
            await readFile('packages/svelte-imageway/package.json', 'utf8'),
          ).version,
          rows,
          complete: rows.length === 2,
        },
        null,
        2,
      ) + '\n',
    );
  }
}
console.log(JSON.stringify(rows, null, 2));
