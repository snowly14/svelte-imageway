# Adapters and runtime

Wrap the actual adapter object to preserve all official adapter Vite/runtime hooks:

```ts
import node from '@sveltejs/adapter-node';
import { imageAdapter } from 'svelte-imageway/kit';
// Inside sveltekit configuration:
sveltekit({ adapter: imageAdapter(node()) });
```

`imageAdapter('node'|'static'|'cloudflare'|'vercel'|'netlify')` dynamically imports the selected official adapter (install it first). For adapter-auto, resolve the actual deployment target explicitly rather than guessing from an unknown environment. A supplied Bun/Deno adapter needs an explicit matching target and verified runtime; there is no invented official Bun/Deno adapter package.

Static: generate imports at build time, optionally publish them directly to CDN storage. Dynamic URL strings need a real external provider on static sites. Node/Bun: use the Sharp service with sourceRoot, signing policy and disk cache. Cloudflare/Vercel/Netlify: native providers are the default; local Sharp on an incompatible edge target is rejected with a clear error. Native deployment entitlement and external origin allowlisting remain platform configuration.

```ts
// src/hooks.server.ts
import { imageHandle } from 'svelte-imageway/kit';
export const handle = imageHandle({
  sourceRoot: '/approved/images',
  publicSources: false,
  signingKeys: { current: 'IMAGEWAY_SIGNING_KEY' },
});
```

Compose with existing hooks using SvelteKit sequence. The handler only intercepts the configured image route and leaves prerender/streaming SSR resolution intact. It never buffers arbitrary streamed page HTML or mutates transformPageChunk output. Place preload hints before the response is committed; a hook cannot retrofit 103 after streaming starts.

Verified apps: basic Kit, adapter-static, adapter-node, local Wrangler bindings, standalone Node/Bun and Docker. Official Cloudflare/Vercel/Netlify adapter wrappers are constructed/type-checked and their native URLs have conformance tests. Cloud account deployment has not been executed. Deno Deploy and Vercel/Netlify Edge use their native providers; this preview does not ship an unmeasured Sharp/WASM edge runtime.

Cache defaults private. Explicit public mutable originals use 60 seconds plus SWR; verified content-hash URLs may be immutable. Signed public URLs clamp TTL to expiration with must-revalidate. Signatures do not make a mutable source immutable. See the threat model and topology guide before sharing cache across tenants.

For a custom Node pipeline that generates several representations from the same upload, prepare an owned source once:

```ts
import { ImageProcessor } from 'svelte-imageway/node';

const processor = new ImageProcessor({ directory: '.imageway-cache' });
const source = processor.prepare(uploadedBytes); // Uint8Array, copied once
const [small, large] = await Promise.all([
  source.process({ key: 'upload', w: 320 }, 'webp', undefined, false),
  source.process({ key: 'upload', w: 1280 }, 'webp', undefined, false),
]);
```

The returned PreparedImageSource is frozen and exposes byteLength, digest and process, never its source bytes. Mutating uploadedBytes afterwards cannot change the snapshot. The last false disables preview computation when only encoded bytes are needed; the default remains true. Standard process(data, ...) still reads the supplied input anew. Retaining prepared sources retains their input memory: custom services must bound their own source lifetime/cache. The built-in HTTP service does this automatically with its original byte budget, count cap and absolute 60-second source TTL. Authorization is checked for each request, including cache hits.

The December 2026 packed-package matrix executes builds for static, Node, Vercel, Cloudflare and Netlify using Node 24.22.0. Vercel's adapter rejects a default runtime inferred from Node 26; use its supported Node 22/24 build runtime or explicitly configure a supported runtime. These are local builds of a prerendered image page, not production deployments or proofs that Sharp can run in an edge isolate. Runtime Node/static browser smoke and local Worker emulation are recorded separately. Cloud account access is required for a real deployment; no resources are provisioned by this matrix.

The current processing cache validates metadata and encoded bytes with an integrity trailer. An upgrade from the previous envelope intentionally regenerates cached variants once. Rebuild before measuring warm-cache behavior. The Node handler returns a no-store 499 for requests observed as cancelled at processing stage boundaries; it preserves a shared codec job that another observer may still need.

The 17 December2026 [container validation](../../bench/results/december-2026/release-3.2.0/docker.json) runs both the canonical Dockerfile and generated deployment pinned to npm3.2.0 on a real Linux Docker host in GitHub CI. Both serve Sharp WebP output, reuse the persistent volume after container restart, run as UID1000 with a read-only filesystem/dropped capabilities, and pass HTTP cache/security smoke checks. This is separate from local Worker emulation and is not a production cloud deployment. `bun scripts/docker-smoke.ts` requires an existing Docker daemon and cleans up only its own containers, volumes and image tags. See `.github/workflows/services.yml` for the reproducible runner.
