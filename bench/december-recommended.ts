import { mkdir, cp, writeFile, readFile, readdir, rm } from 'node:fs/promises';
import { resolve, join, extname, sep } from 'node:path';
import { createServer } from 'node:http';
import { chromium } from '@playwright/test';
import sharp from 'sharp';
import { execute, environment, summary } from './photographic/common.ts';
const base = resolve('.local/december-optimization/recommended');
await mkdir(base, { recursive: true });
const names = ['kodim01.png', 'kodim13.png', 'kodim15.png'];
const engines = ['imageway', 'enhanced-img', 'imagetools'];
const rows: Record<string, unknown>[] = [];
const report = {
  environment: await environment(),
  protocol:
    'B: six rotated/reversed sequential rounds, fresh Node processes; cold tool cache then disk warm; actual SSR/hydration page with 3 photos. Imageway Picture ordinary imports/defaults incl previews; enhanced:img dynamic ?enhanced imports/defaults; imagetools explicit upstream-guide width/format example (300/500/700, webp/avif/jpg, as=picture). Work/quality differ deliberately. Build wall includes Node startup, client+SSR builds, rendering and emitted-file validation; Node RSS excludes the browser. Actual Chromium selected file/decoded dimensions, warnings, image bytes, all emitted JS/CSS gzip9 and HTML separately. No perceptual equivalence or generalized speed ranking.',
  sources: [
    'https://svelte.dev/docs/kit/images',
    'https://github.com/JonasKruckenberg/imagetools/blob/main/docs/guide/getting-started.md',
  ],
  rows,
  summary: [] as unknown[],
  complete: false,
};
for (let round = 0; round < 6; round++) {
  const rotated = [...engines.slice(round % 3), ...engines.slice(0, round % 3)];
  for (const engine of round % 2 ? rotated.reverse() : rotated) {
    const root = join(base, engine);
    await mkdir(root, { recursive: true });
    for (const name of names) await cp(join('.local/photographic/corpus', name), join(root, name));
    const query =
      engine === 'imageway'
        ? ''
        : engine === 'enhanced-img'
          ? '?enhanced'
          : '?w=300;500;700&format=webp;avif;jpg&as=picture';
    const imports = names.map((name, i) => `import p${i} from './${name}${query}';`).join('');
    const markup =
      engine === 'imageway'
        ? '<Picture src={photo} alt="Photograph" sizes="100vw" priority={i===0}/>'
        : engine === 'enhanced-img'
          ? '<enhanced:img src={photo} alt="Photograph" sizes="100vw" loading={i===0?"eager":"lazy"} fetchpriority={i===0?"high":"auto"}/>'
          : '<picture>{#each Object.entries(photo.sources) as [format,srcset]}<source type={"image/"+(format==="jpg"?"jpeg":format)} {srcset} sizes="100vw"/>{/each}<img src={photo.img.src} width={photo.img.w} height={photo.img.h} alt="Photograph" sizes="100vw" loading={i===0?"eager":"lazy"}/></picture>';
    await writeFile(
      join(root, 'App.svelte'),
      `<script>${engine === 'imageway' ? "import {Picture} from 'svelte-imageway';" : ''}${imports}const photos=[p0,p1,p2];</script>{#each photos as photo,i}${markup}{/each}<style>:global(img){display:block;width:100%;height:auto}:global(body){margin:0}</style>`,
    );
    await writeFile(
      join(root, 'index.html'),
      '<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><div id="app"></div><script type="module" src="/main.js"></script></body></html>',
    );
    await writeFile(
      join(root, 'main.js'),
      'import {hydrate} from "svelte";import App from "./App.svelte";hydrate(App,{target:document.getElementById("app"),recover:false});',
    );
    await writeFile(
      join(root, 'ssr.js'),
      'import {render} from "svelte/server";import App from "./App.svelte";export function page(){return render(App)}',
    );
    await rm(join(root, 'node_modules/.cache'), { recursive: true, force: true });
    for (const cache of ['cold', 'warm']) {
      const start = performance.now();
      const { stdout } = await execute(
        'node',
        [resolve('bench/thumbhash/client-child.ts'), resolve('packages/svelte-imageway'), root],
        {
          cwd: root,
          env: { ...process.env, IMAGEWAY_CLIENT_ENGINE: engine, IMAGEWAY_CLIENT_DEFAULTS: 'true' },
          timeout: 120000,
          maxBuffer: 2_000_000,
        },
      );
      const result = JSON.parse(stdout.trim().split('\n').at(-1)!);
      const buildWallMs = performance.now() - start;
      const assets: Record<string, unknown>[] = [];
      async function walk(dir: string) {
        for (const e of await readdir(dir, { withFileTypes: true })) {
          const file = join(dir, e.name);
          if (e.isDirectory()) await walk(file);
          else if (/\.(webp|avif|jpe?g|png)$/.test(file)) {
            const bytes = await readFile(file);
            const meta = await sharp(bytes).metadata();
            assets.push({
              bytes: bytes.length,
              width: meta.width,
              height: meta.height,
              format: meta.format,
            });
          }
        }
      }
      await walk(join(root, 'dist'));
      let browserResult: unknown;
      if (round === 0 && cache === 'cold') {
        const server = createServer(async (req, res) => {
          try {
            const path = decodeURIComponent(new URL(req.url ?? '/', 'http://localhost').pathname);
            const file = resolve(root, 'dist', '.' + (path === '/' ? '/index.html' : path));
            if (!file.startsWith(join(root, 'dist') + sep)) throw Error('path');
            res.setHeader(
              'content-type',
              (
                {
                  '.html': 'text/html',
                  '.js': 'text/javascript',
                  '.css': 'text/css',
                  '.webp': 'image/webp',
                  '.avif': 'image/avif',
                  '.jpg': 'image/jpeg',
                  '.jpeg': 'image/jpeg',
                  '.png': 'image/png',
                } as Record<string, string>
              )[extname(file)] ?? 'application/octet-stream',
            );
            res.end(await readFile(file));
          } catch {
            res.statusCode = 404;
            res.end();
          }
        });
        await new Promise<void>((ready) => server.listen(0, '127.0.0.1', ready));
        const address = server.address();
        if (!address || typeof address === 'string') throw Error('address');
        const browser = await chromium.launch();
        try {
          const page = await browser.newPage({
            viewport: { width: 640, height: 800 },
            deviceScaleFactor: 1,
          });
          const errors: string[] = [];
          page.on('pageerror', (e) => errors.push(e.message));
          page.on('console', (m) => {
            if (['warning', 'error'].includes(m.type())) errors.push(m.text());
          });
          await page.goto(`http://127.0.0.1:${address.port}`);
          for (const image of await page.locator('img').all()) {
            await image.scrollIntoViewIfNeeded();
            await image.evaluate(async (image: HTMLImageElement) => {
              await image.decode();
            });
          }
          const images = await page.locator('img').evaluateAll((nodes) =>
            nodes.map((image) => ({
              src: (image as HTMLImageElement).currentSrc,
              width: (image as HTMLImageElement).naturalWidth,
              height: (image as HTMLImageElement).naturalHeight,
            })),
          );
          if (images.length !== 3 || errors.length)
            throw Error(JSON.stringify({ engine, images, errors }));
          const selected = [];
          for (const image of images) {
            const response = await fetch(image.src);
            const bytes = Buffer.from(await response.arrayBuffer());
            const meta = await sharp(bytes).metadata();
            selected.push({
              ...image,
              bytes: bytes.length,
              format: meta.format,
              encodedWidth: meta.width,
              encodedHeight: meta.height,
            });
          }
          browserResult = { images: selected, errors };
        } finally {
          await browser.close();
          await new Promise<void>((done, reject) => server.close((e) => (e ? reject(e) : done())));
        }
      }
      rows.push({ round, engine, cache, buildWallMs, ...result, assets, browserResult });
      await writeFile(join(base, 'report.json'), JSON.stringify(report, null, 2) + '\n');
    }
  }
}
report.summary = engines.flatMap((engine) =>
  ['cold', 'warm'].map((cache) => {
    const selected = rows.filter((r) => r.engine === engine && r.cache === cache);
    return {
      engine,
      cache,
      buildWallMs: summary(selected.map((r) => Number(r.buildWallMs))),
      peakRssBytes: summary(selected.map((r) => Number(r.peakRssBytes))),
      jsCssGzip: summary(selected.map((r) => Number(r.totalGzipBytes))),
      htmlGzip: summary(selected.map((r) => Number(r.htmlGzipBytes))),
    };
  }),
);
report.complete = true;
await writeFile(join(base, 'report.json'), JSON.stringify(report, null, 2) + '\n');
