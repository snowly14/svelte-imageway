import { writeFile } from 'node:fs/promises';
import sharp from 'sharp';
import { fetchRemote, sniff } from '../packages/svelte-imageway/dist/node/index.js';
import { defineConfig } from '../packages/svelte-imageway/dist/core/index.js';
const url =
  'https://raw.githubusercontent.com/snowly14/svelte-imageway/main/examples/components/src/landscape.png';
const config = defineConfig({ allowedOrigins: [new URL(url).origin], timeoutMs: 10000 });
const bytes = await fetchRemote(url, config);
const metadata = await sharp(bytes).metadata();
if (sniff(bytes) !== 'png' || !metadata.width || !metadata.height)
  throw Error('Unexpected public fixture');
let bounded = false;
try {
  await fetchRemote(url, defineConfig({ ...config, maxInputBytes: 128 }));
} catch (error) {
  bounded = (error as { code?: string }).code === 'INPUT_SIZE';
}
if (!bounded) throw Error('Remote byte limit did not reject');
await writeFile(
  '.local/december-optimization/remote-smoke.json',
  JSON.stringify(
    {
      url,
      bytes: bytes.length,
      width: metadata.width,
      height: metadata.height,
      realHttpsPinnedTransport: true,
      byteLimitRejected: true,
      scope:
        'Real public HTTPS transport success and byte limit, not a DNS-rebinding penetration test.',
    },
    null,
    2,
  ) + '\n',
);
