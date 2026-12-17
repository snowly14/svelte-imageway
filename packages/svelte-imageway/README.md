<!-- Generated from the root README by scripts/package-readme.ts. -->

# svelte-imageway

Responsive images for **Svelte 5 and SvelteKit**. Import a local image normally, render `Image` or `Picture`, and let the Vite plugin generate responsive assets, dimensions and previews.

```svelte
<script lang="ts">
  import { Image } from 'svelte-imageway';
  import mountain from './mountain.jpg';
</script>

<Image src={mountain} alt="A mountain trail at sunrise" priority sizes="100vw" />
```

Normal imports, required `alt`, useful SSR, and no generated image type file. Original files stay unchanged. Local processing uses Sharp/libvips; bounded Rust/WASM accelerates preview calculations without adding WASM to browser bundles.

[Installation](#installation) · [Image or Picture](#image-or-picture) · [Configuration](#configuration) · [Uploads and remote images](#uploads-and-remote-images) · [Performance](#performance) · [Development](#development)

## Installation

```sh
bun add svelte-imageway
```

Requires Node **22.17+**, Svelte **5.57.1+** and Vite **8**. The SvelteKit integration targets **Kit 3.1+**. Rust is not required in consuming projects. Sharp is an optional dependency installed by default; if your installation skips optional dependencies, install `sharp` for local image processing.

Add the plugin to your existing Vite config, keeping your adapter and other options:

```ts
// vite.config.ts — SvelteKit
import { defineConfig } from 'vite';
import { sveltekit } from '@sveltejs/kit/vite';
import { imageway } from 'svelte-imageway/vite';

export default defineConfig({
  plugins: [imageway(), sveltekit()],
});
```

For plain Svelte/Vite, replace `sveltekit()` with `svelte()` from `@sveltejs/vite-plugin-svelte`. Start your existing app with `bun run dev`; local imports need no account or configuration file.

## Quality and original images

`quality` is an integer from 1 to 100. For a direct local import, a literal component prop generates that exact encoding at build time:

```svelte
<script lang="ts">
  import { Image, Picture } from 'svelte-imageway';
  import photo from './photo.jpg';
</script>

<Image src={photo} quality={80} alt="Mountain trail" />
<Picture src={photo} quality={85} alt="Mountain trail" />
<Image src={photo} unoptimized width={1200} height={800} alt="Original photograph" />
```

A dynamic quality prop uses the Vite config's `qualities` ladder (default `50, 65, 75, 85, 95`), selecting the first generated value at least as large as requested. For example, dynamic 80 selects 85. Include 100 in your configured ladder if a dynamic control needs it. A literal `quality={100}` generates 100 directly. Provider URLs receive the requested quality; each provider/service can impose its own permitted ladder or fixed-variant restrictions. PNG/SVG and other lossless outputs do not promise a perceptual change from a quality number.

For wrapper components, arrays, or headless `getImageProps`, declare the local qualities on the import so the assets exist before rendering:

```ts
import photo from './photo.jpg?w=320;640&format=webp;jpg&qualities=60;85&img';
// <Image src={photo} quality={60} alt="..." />
```

Literal-prop inference follows direct image imports and Image/Picture aliases in the same Svelte file; it does not guess values flowing through arbitrary application code. Explicit `qualities` imports use their declared ladder. Unsupported overrides now fail clearly instead of silently reusing another encoding. More qualities mean more build work and assets: at most 8 quality levels and 256 variants across a quality module; each individual quality still has the existing 64-variant cap. Runtime request limits and concurrency defaults are unchanged.

`unoptimized` serves the original source like a native image: no provider URL building, generated picture sources or generated preview. Static `unoptimized` on a direct import can bypass processing and build without Sharp when no other use needs the optimized import. For a reactive flag, optimized variants may still be built for its false state. Ordinary imports retain their original URL; quality-aware artifacts carry original-source metadata when passthrough is requested by the component. A manually constructed or headless quality artifact needs that metadata, or pass a raw URL/`?url` import instead. Quality-only imports do not publish an extra original. Original images retain their original metadata; use sanitized originals if they contain private metadata. The raw URL must be publicly reachable; an opaque/private storage key does not become public automatically. Supply width and height when raw-URL dimensions are not known. Native callbacks, loading, priority and user-provided native attributes remain supported.

## Image or Picture

| Component | Generated markup                           | Use it for                                       |
| --------- | ------------------------------------------ | ------------------------------------------------ |
| `Image`   | `<img>`                                    | Responsive widths, previews and priority loading |
| `Picture` | `<picture><source … /><img … /></picture>` | Multiple formats and art direction               |

Both accept the same normal image import. `Image` uses the generated WebP representation when available, otherwise the configured fallback. `Picture` exposes generated format sources so the browser chooses one. Generating several files at build time does **not** make the browser download every file.

```svelte
<script lang="ts">
  import { Picture } from 'svelte-imageway';
  import mountain from './mountain.jpg';
</script>

<Picture src={mountain} alt="A mountain trail" sizes="(min-width: 960px) 960px, 100vw" />
```

- `alt` is required. Use `alt=""` for a decorative image.
- `priority` enables eager loading, high fetch priority and a matching preload. Use it for the likely largest visible image; other images load lazily.
- Local imports supply intrinsic dimensions. For dynamic sources, provide `width` and `height` from your application or CMS.
- Native attributes, `onload` and `onerror` are forwarded. `loadingContent` and `errorContent` accept Svelte snippets; `loading="lazy"` or `"eager"` controls native loading.
- Dimensions, responsive markup and previews work in SSR without JavaScript. Reveal animation respects reduced motion.

```svelte
<Image src={mountain} alt="A mountain trail">
  {#snippet loadingContent()}<span>Loading image…</span>{/snippet}
  {#snippet errorContent()}<span>Image unavailable</span>{/snippet}
</Image>
```

`Picture` also accepts typed `sources` and a `source` snippet for art direction. [Examples and component types](https://github.com/snowly14/svelte-imageway/blob/main/docs/guides/local-images.md).

## What happens to an import?

1. The plugin reads and validates the source and applies orientation.
2. It generates bounded responsive widths and configured formats, plus an optional small preview.
3. Production assets receive content-hashed URLs and are reused through persistent caches. Development encodes variants when requested.
4. The component renders responsive attributes, dimensions and the appropriate loading policy.

The imported value remains a **URL string pointing to the original**. A native `<img src={mountain}>` still serves that original; Imageway components resolve its associated optimized metadata automatically. This explains why the original and optimized files can both appear in a build. There is no `imageway-env.d.ts` or type-generation step.

Use `?url` to bypass local processing, or `imageway({ autoImports: false })` to disable automatic imports. Ordinary SVG icons and dependency assets keep Vite's behavior.

## Configuration

```ts
imageway({
  config: {
    widths: [320, 640, 960, 1280],
    formats: ['avif', 'webp', 'jpeg'],
    quality: 75,
    placeholder: 'lqip',
  },
  concurrency: 2, // optional: bound active transforms on a smaller machine
});
```

Quality 75 is the default encoder setting, not a guarantee of equal perceptual quality across codecs. Originals are never overwritten. Transparency can replace a JPEG fallback with PNG; animation handling avoids silently flattening supported animated inputs.

Local imports accept up to **16 width entries** and **64 requested width/format combinations** per image. Larger directives fail explicitly before creating variant cache entries. [Import limits](https://github.com/snowly14/svelte-imageway/blob/main/docs/guides/local-images.md).

For a WebP-only local workflow, set `formats: ['webp']` to avoid encoding other formats. By default, production builds omit AVIF only when **every matching WebP size is no larger**. Both formats must be encoded before that byte comparison. Explicit format directives stay exact; `pruneLargerFormats: false` retains all default formats.

Local-import preview strategies are `lqip` (default), `color`, `thumbhash`, `blurhash` and `none`. Previews are generated on the build/server side. Rust handles colour histograms, hash projections, and ThumbHash/BlurHash display decoding (plus ThumbHash PNG assembly) in a precompiled, fixed-memory module; Sharp handles image codecs. The browser receives display-ready previews, not a hash decoder or Rust runtime. [Native architecture and contributor steps](https://github.com/snowly14/svelte-imageway/blob/main/CONTRIBUTING.md).

Hash previews include a display-ready data URL as well as the compact hash. That data URL can be larger than LQIP; hash length alone is not the transferred preview size.

When a specific image needs custom settings, advanced imports return a typed `ImageArtifact`:

```ts
import mountain from './mountain.jpg?w=400;800;1200&format=webp&q=80&placeholder=color&img';
```

Directives end in `&img` (or use `?img`) so bundled declarations match them. Normal imports remain the usual starting point. [Supported formats, directives and limits](https://github.com/snowly14/svelte-imageway/blob/main/docs/guides/local-images.md).

## Uploads and remote images

An image uploaded **after deployment** cannot be processed by a completed static build. Configure a runtime optimizer or an external image provider, store the upload, and pass its approved key or URL to the component. A `blob:` URL or arbitrary remote string does not create an optimizer by itself.

For example, select a provider in Vite:

```ts
import { cloudinary } from 'svelte-imageway/providers/cloudinary';

imageway({
  config: { provider: cloudinary({ cloudName: 'your-public-cloud' }) },
});
```

```svelte
<Image src="uploads/mountain.jpg" width={1200} height={800} alt="An uploaded mountain photo" />
```

The provider must be configured in your account. Local import artifacts continue to use their generated assets. Provider factories, CMS helpers, hostname maps and subtree overrides are available; unsupported transforms fail explicitly. Imageway supplies integrations, not an included CDN or storage account. [Providers and CMS](https://github.com/snowly14/svelte-imageway/blob/main/docs/guides/remote-and-cms.md).

For self-hosting, `/kit` exports `imageHandle` and `createImageService`; `/node` exposes `ImageProcessor`, including prepared-source reuse for upload variants. Configure source roots, approved origins and server-side signing before exposing a runtime service. [Runtime setup](https://github.com/snowly14/svelte-imageway/blob/main/docs/guides/adapters-and-runtime.md) · [Security](https://github.com/snowly14/svelte-imageway/blob/main/SECURITY.md).

## Other APIs

| Export or entry            | Purpose                                                 |
| -------------------------- | ------------------------------------------------------- |
| `getImageProps` / `/props` | Responsive attributes for custom markup                 |
| `ImageConfigProvider`      | Configuration for a component subtree                   |
| `BackgroundImage`          | Responsive CSS backgrounds                              |
| `ImageMeta`                | Open Graph, Twitter and image metadata                  |
| `/providers/*`, `/cms`     | Provider URLs and CMS image metadata                    |
| `/publish`                 | Publish immutable build assets through a storage target |
| `/edge`                    | Cloudflare runtime integration with platform bindings   |

CLI tools are included:

```sh
bun x svelte-imageway init
bun x svelte-imageway optimize ./images --format webp --width 960
bun x svelte-imageway codecs --json
bun x svelte-imageway audit ./src --json
```

The CLI can also prepare deployment files and migration previews. It does not provision paid resources automatically. [CLI reference](https://github.com/snowly14/svelte-imageway/blob/main/docs/guides/cli.md) · [Asset publication](https://github.com/snowly14/svelte-imageway/blob/main/docs/guides/publication.md).

## Performance

Development validation (16 December 2026) removes 72 redundant build-cache copies on the 24-photo control and adds disk-artifact integrity checks. Warm/RSS gains vary by period, and cold-build leadership remains unmet. The new cache envelope deliberately requires one rebuild. [Complete protocols, negative results, browser costs and deployment limits](https://github.com/snowly14/svelte-imageway/blob/main/bench/DECEMBER-2026.md).

The [3.1.10 measurements](https://github.com/snowly14/svelte-imageway/blob/main/bench/PERF-3.1.10.md) report **2951/3097 JS gzip bytes** for the complete Image/Picture entries, with Svelte externalized, plus **206 CSS bytes each**. Final real Image/Picture/Both pages save **7/8/6 total gzip bytes** in seven paired builds, counting all emitted JS/CSS and Svelte. **The under-2000-byte goal remains unmet.**

The bounded Rust PNG kernel takes **4.551 µs** at 32×32 versus **9.982 µs** for the preceding Rust kernel and **8.461 µs** for an optimized JS control, including host checks/copies/owned output. Its module grows **14838→17983 bytes** while keeping fixed **64 KiB** memory. Complete ThumbHash previews remain about **4.96 ms** and regress slightly in the paired study. The browser receives display-ready previews; no browser WASM or consumer Rust compiler is required. Sharp/libvips still handles image codecs. [Native design and all costs](https://github.com/snowly14/svelte-imageway/blob/main/docs/adr/0033-sliced-png-crc.md).

The current development cache envelope verifies SHA-256 over metadata and encoded bytes. This deliberately invalidates earlier Node processing caches and causes one full rebuild; subsequent builds reuse the new cache. Historical 3.1.10 measurements below concern its previous reviewed fingerprint, not compatibility with this development change. A reviewed source fingerprint previously preserved valid Node image/preview caches from 3.1.9 when source, codec versions, configuration and expiry matched. Seven local trials measure the first upgraded build at **84.15 ms**; without the compatibility rule it takes **5570.33 ms** in a separate period. All 222 cache files and 156 image URLs/bytes remain unchanged. This measures a valid-cache upgrade, not a cold build. **Edge caches are deliberately invalidated** and now include their owned security policy, preventing reuse after stricter input/pixel/output limits. [Compatibility and safety](https://github.com/snowly14/svelte-imageway/blob/main/docs/adr/0036-reviewed-node-cache-and-edge-namespace.md).

Lazy SVG parser loading reduces unnecessary photographic startup. The first SVG pays the deferred load; the strict geometry-only validator still runs before decoding. Explicit logical concurrency 1/2/4 was measured with the existing single native executor: four tasks retain the best photo throughput, while peak photo RSS rises slightly in the final period. Concurrency defaults are unchanged. [Startup and first-SVG costs](https://github.com/snowly14/svelte-imageway/blob/main/docs/adr/0034-lazy-svg-validator.md).

Historical build timers preloaded main-thread Sharp through shared helpers. The [startup-inclusive control](https://github.com/snowly14/svelte-imageway/blob/main/bench/STARTUP-HELPER-2026-11-02.md) corrects this setup and retains all original samples; full-process and build timings are separate. Build/RSS leadership remains open. The equal-output photo comparison still trails imagetools/enhanced-img; synthetic and full-preview regressions remain in the report. No general codec, image-quality/output-weight, HTTP or market-leadership improvement is claimed. Paid cloud deployments are unverified. JPEG XL/HEIC support depends on installed codecs; use `codecs --json`. [All protocols, machine notes and raw samples](https://github.com/snowly14/svelte-imageway/blob/main/bench/PERF-3.1.10.md) · [Historical results and release verification](https://github.com/snowly14/svelte-imageway/blob/main/REPORT.md) · [Reproduction](https://github.com/snowly14/svelte-imageway/blob/main/bench/README.md).

## Development

```sh
bun install --frozen-lockfile
bun run check
bun run format:check
bun run package:check
bun run check:budget
bun run check:picture-budget
bun run build:components
bun run test:e2e
```

[Contributing and native rebuilds](https://github.com/snowly14/svelte-imageway/blob/main/CONTRIBUTING.md) · [Architecture decisions](https://github.com/snowly14/svelte-imageway/blob/main/docs/adr/0001-architecture.md) · [3.0 migration](https://github.com/snowly14/svelte-imageway/blob/main/docs/guides/migration-3.md) · [Changelog](https://github.com/snowly14/svelte-imageway/blob/main/packages/svelte-imageway/CHANGELOG.md) · [Report an issue](https://github.com/snowly14/svelte-imageway/issues)

MIT — [LICENSE](https://github.com/snowly14/svelte-imageway/blob/main/LICENSE). Third-party algorithm notices ship with the preview artifact.

Development checks explicitly include library Svelte components and the active component example; the deferred documentation website stays outside their scope. Synthetic benchmarks support `IMAGEWAY_BENCH_RESULTS=.local/my-study bun run bench:build`; see [the benchmark protocol](https://github.com/snowly14/svelte-imageway/blob/main/bench/README.md) for quality and timing limits.
