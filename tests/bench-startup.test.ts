import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { expect, it } from 'vitest';

it('keeps Sharp out of lightweight benchmark helpers until explicitly collecting backend metadata', async () => {
  const script = `
    import {createRequire} from 'node:module';
    const require=createRequire(import.meta.url);
    const loaded=()=>Object.keys(require.cache).some(p=>p.replaceAll('\\\\','/').includes('/node_modules/sharp/'));
    const before=loaded();
    const common=await import(process.argv[1]);
    const hash=common.digest('abc');
    const afterDigest=loaded();
    const metadata=await common.environment();
    console.log(JSON.stringify({before,afterDigest,afterMetadata:loaded(),hash,sharpVersion:metadata.sharp.sharp}));
  `;
  const { stdout } = await promisify(execFile)(
    'node',
    [
      '--input-type=module',
      '-e',
      script,
      new URL('../bench/photographic/common.ts', import.meta.url).href,
    ],
    { timeout: 30_000 },
  );
  expect(JSON.parse(stdout.trim())).toEqual({
    before: false,
    afterDigest: false,
    afterMetadata: true,
    hash: 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    sharpVersion: '0.35.5',
  });
});
