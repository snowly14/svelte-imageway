import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { chromium } from '@playwright/test';
import sharp from 'sharp';
const root = resolve('.local/december-optimization/visual');
await mkdir(root, { recursive: true });
const rows = [];
for (const name of ['kodim01.png', 'kodim13.png', 'kodim23.png']) {
  const source = await readFile(join('.local/photographic/corpus', name));
  const items = [];
  for (const format of ['png', 'jpeg', 'webp', 'avif'] as const) {
    const bytes = await sharp(source)
      .autoOrient()
      .resize({ width: 384, withoutEnlargement: true })
      .toFormat(format, format === 'jpeg' ? { quality: 75, mozjpeg: true } : { quality: 75 })
      .toBuffer();
    const file = name + '.' + format;
    await writeFile(join(root, file), bytes);
    items.push(
      `<figure><figcaption>${name} · ${format} · ${bytes.length} B</figcaption><img src="data:image/${format};base64,${bytes.toString('base64')}"/></figure>`,
    );
  }
  rows.push(items.join(''));
}
const html = `<!doctype html><meta charset="utf-8"><style>body{font:14px system-ui;margin:16px;background:white}main{display:grid;grid-template-columns:repeat(4,384px);gap:8px}figure{margin:0}img{display:block;width:384px}figcaption{padding:8px 0}</style><h1>Visual encoding check at width 384 — q75 is not perceptually equal</h1><main>${rows.join('')}</main>`;
await writeFile(join(root, 'index.html'), html);
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
  await page.setContent(html);
  await page.waitForFunction(() =>
    [...document.images].every((i) => i.complete && i.naturalWidth > 0),
  );
  await page.screenshot({ path: join(root, 'contact-sheet.png'), fullPage: true });
} finally {
  await browser.close();
}
