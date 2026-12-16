import { mkdir, cp, writeFile, readFile } from 'node:fs/promises';
import { resolve, join, extname, sep } from 'node:path';
import { createServer } from 'node:http';
import { chromium, firefox, webkit } from '@playwright/test';
import { execute, environment } from './photographic/common.ts';
const root = resolve('.local/december-optimization/pages');
await mkdir(root, { recursive: true });
const rows: Record<string, unknown>[] = [];
const report = {
  environment: await environment(),
  protocol:
    'Actual SSR and hydrated pages, Svelte runtime included, every emitted JS/CSS gzip9 summed per file, HTML separately. 3 component combinations x 5 previews. Chromium/Firefox/WebKit with and without JS; image HTTP requests recorded. No production transfer-encoding assumption.',
  rows,
  complete: false,
};
for (const scenario of ['Image', 'Picture', 'Both'])
  for (const placeholder of ['none', 'color', 'lqip', 'thumbhash', 'blurhash']) {
    const directory = join(root, scenario, placeholder);
    await mkdir(directory, { recursive: true });
    await cp('.local/photographic/corpus/kodim01.png', join(directory, 'photo.png'));
    await writeFile(
      join(directory, 'index.html'),
      '<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><div id="app"></div><script type="module" src="/main.js"></script></body></html>',
    );
    const image = (name: string) => `<${name} src={photo} alt="Photo" priority sizes="480px"/>`;
    await writeFile(
      join(directory, 'App.svelte'),
      `<script>import {Image,Picture} from 'svelte-imageway';import photo from './photo.png';</script>${scenario === 'Both' ? image('Image') + image('Picture') : image(scenario)}`,
    );
    await writeFile(
      join(directory, 'main.js'),
      'import {hydrate} from "svelte";import App from "./App.svelte";hydrate(App,{target:document.getElementById("app"),recover:false});globalThis.__imagewayHydrated=true;',
    );
    await writeFile(
      join(directory, 'ssr.js'),
      'import {render} from "svelte/server";import App from "./App.svelte";export function page(){return render(App)}',
    );
    const started = performance.now();
    const { stdout } = await execute(
      'node',
      [resolve('bench/thumbhash/client-child.ts'), resolve('packages/svelte-imageway'), directory],
      {
        env: { ...process.env, IMAGEWAY_CLIENT_PLACEHOLDER: placeholder },
        timeout: 120000,
        maxBuffer: 2_000_000,
      },
    );
    const row: Record<string, unknown> = {
      scenario,
      placeholder,
      buildAndSsrMs: performance.now() - started,
      ...JSON.parse(stdout.trim().split('\n').at(-1)!),
    };
    const server = createServer(async (req, res) => {
      try {
        const name = decodeURIComponent(new URL(req.url ?? '/', 'http://localhost').pathname);
        const file = resolve(directory, 'dist', '.' + (name === '/' ? '/index.html' : name));
        if (!file.startsWith(join(directory, 'dist') + sep)) throw Error('path');
        res.setHeader(
          'content-type',
          (
            {
              '.html': 'text/html',
              '.js': 'text/javascript',
              '.css': 'text/css',
              '.webp': 'image/webp',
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
    await new Promise<void>((resolveReady) => server.listen(0, '127.0.0.1', resolveReady));
    const address = server.address();
    if (!address || typeof address === 'string') throw Error('address');
    const browsers = [];
    try {
      for (const [name, engine] of [
        ['chromium', chromium],
        ['firefox', firefox],
        ['webkit', webkit],
      ] as const) {
        const browser = await engine.launch();
        try {
          for (const javaScriptEnabled of [false, true]) {
            const page = await browser.newPage({
              javaScriptEnabled,
              viewport: { width: 640, height: 800 },
              deviceScaleFactor: 1,
              reducedMotion: 'reduce',
            });
            const errors: string[] = [];
            const images: string[] = [];
            page.on('pageerror', (error) => errors.push(error.message));
            page.on('console', (message) => {
              if (message.type() === 'warning' || message.type() === 'error')
                errors.push(message.text());
            });
            page.on('response', (response) => {
              if (response.request().resourceType() === 'image') images.push(response.url());
            });
            await page.goto(`http://127.0.0.1:${address.port}`);
            await page.waitForFunction(() =>
              [...document.images].every((image) => image.complete && image.naturalWidth > 0),
            );
            const values = await page.locator('img').evaluateAll((nodes) =>
              nodes.map((node) => ({
                src: (node as HTMLImageElement).currentSrc,
                width: (node as HTMLImageElement).naturalWidth,
                alt: node.getAttribute('alt'),
              })),
            );
            if (
              errors.length ||
              values.length !== (scenario === 'Both' ? 2 : 1) ||
              images.length > 1
            )
              throw Error(
                JSON.stringify({
                  name,
                  scenario,
                  placeholder,
                  javaScriptEnabled,
                  errors,
                  values,
                  images,
                }),
              );
            browsers.push({ name, javaScriptEnabled, values, imageRequests: images });
            await page.close();
          }
        } finally {
          await browser.close();
        }
      }
    } finally {
      await new Promise<void>((done, reject) =>
        server.close((error) => (error ? reject(error) : done())),
      );
    }
    row.browsers = browsers;
    rows.push(row);
    await writeFile(join(root, 'report.json'), JSON.stringify(report, null, 2) + '\n');
  }
report.complete = true;
await writeFile(join(root, 'report.json'), JSON.stringify(report, null, 2) + '\n');
