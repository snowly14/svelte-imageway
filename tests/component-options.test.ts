import { it, expect } from 'vitest';
import { componentOptions } from '../packages/svelte-imageway/src/lib/vite/component-options.js';
import { defineConfig } from '../packages/svelte-imageway/src/lib/core/config.js';
const config = defineConfig();
const resolve = async () => '/project/photo.png';
it('rewrites exact quality and shorthand src without breaking Svelte attributes', async () => {
  const code =
    '<script>import {Image as Img} from "svelte-imageway";import src from "./photo.png";</script><Img {src} quality={20}/>';
  const result = await componentOptions(code, '/project/App.svelte', config, resolve);
  expect(result?.code).toContain('src={__imageway_prop_0}');
  expect(result?.code).not.toContain('import src from');
  expect(result?.code).toContain('virtual:imageway-quality:');
});
it('bypasses processing for a static unoptimized component', async () => {
  const code =
    '<script>import {Picture} from "svelte-imageway";import src from "./photo.png";</script><Picture {src} unoptimized/>';
  const result = await componentOptions(code, '/project/App.svelte', config, resolve);
  expect(result?.code).toContain('/project/photo.png?url');
  expect(result?.code).not.toContain('virtual:imageway-quality:');
});
it('does not rewrite shadowed image bindings or unrelated components', async () => {
  const code =
    '<script>import {Image} from "svelte-imageway";import photo from "./photo.png";let photos=[];</script>{#each photos as photo}<Image src={photo} quality={20}/>{/each}';
  expect(await componentOptions(code, '/project/App.svelte', config, resolve)).toBeUndefined();
});

it('retains the original import when other code still uses the image', async () => {
  const code =
    '<script>import {Image} from "svelte-imageway";import photo from "./photo.png";console.log(photo);</script><Image src={photo} quality={20}/>';
  const result = await componentOptions(code, '/project/App.svelte', config, resolve);
  expect(result?.code).toContain('import photo from');
});

it('does not turn a spread-overridden unoptimized prop into a permanently raw source', async () => {
  const code =
    '<script>import {Image} from "svelte-imageway";import photo from "./photo.png";let options={};</script><Image src={photo} unoptimized {...options}/>';
  expect(await componentOptions(code, '/project/App.svelte', config, resolve)).toBeUndefined();
});

it('keeps await-bound and destructured snippet sources distinct from imported images', async () => {
  const code =
    '<script>import {Image} from "svelte-imageway";import photo from "./photo.png";let result;</script>{#await result then photo}<Image src={photo} quality={20}/>{/await}';
  expect(await componentOptions(code, '/project/App.svelte', config, resolve)).toBeUndefined();
});
