# December 2026 processing, cache and deployment validation

Historical baseline: unpublished local development at source base `652176c`, package version 3.1.11 already modified when this task began. No publication, cloud provisioning or power-setting changes. [Raw periods](results/december-2026/). Run heavy suites sequentially.

## Selected changes and controls

- Explicit active Svelte diagnostics, excluding the deferred docs website. An injected component type error exits 1.
- SHA-256 integrity over disk metadata and encoded payload; malformed/truncated entries regenerate. One intentional processing-cache rebuild, no compatibility alias. One owned packed allocation and zero-copy unpack of a fresh disk buffer; cache/coalesced-result ownership copies remain.
- Private Vite processing avoids redundant completed-result memory copies, preserving SingleFlight, disk cache, variants, previews and runtime defaults. Untimed instrumentation proves **72→0 copies and 1,324,124→0 retained encoded bytes**, with identical outputs.
- Coalesced Sharp import and reuse of the inspected Sharp instance. Rejected the larger metadata-sharing prototype after worse cold timing/RSS; retain all rejected periods.
- Cancellation checks before source work and at shared processing boundaries; no cancellation of another observer's shared job.
- Correct competitor quality directive, balanced order, preserved result directories, full-process timing and dispersion. Separate equivalent-work and idiomatic/default protocols.
- Packed builds for static/Node/Vercel/Cloudflare/Netlify, optional-Sharp install and independent Worker/Docker opt-in, with CI gates. Vercel's default runtime detection rejects Node26; all five builds pass on Node24.

## Results and limitations

370 unit tests pass on Node22.23.3, Node24.22.0 and Node26.11.1. Final browser suite:24 passes/3 Docker skips; actual local Worker bindings exercised in all three engines. Another90 browser contexts cover Image/Picture/Both and all5 previews with/without JS.210 photographic cold/cache navigations complete with one image request and max CLS0. Real public HTTPS fetch and byte-limit rejection pass. Local Node/static HTTP/browser smokes and isolated archive consumers (BlurHash/ThumbHash) pass. A no-optional-dependencies install imports Node/Vite entries without Sharp and returns SHARP_MISSING for codecs.

Equivalent photographic work emits72 byte-identical images/1,324,124 bytes. Current period: Imageway403.17ms cold/88.99warm/263.25MiB cold RSS, imagetools372.82/77.10/243.12, enhanced-img375.30/81.58/242.95. Imageway still does not lead. Later host conditions produce much larger absolute times; use only paired within-period deltas. A/A controls show nonzero differences. Concurrency1/2/4 includes every warm/invalidation/RSS regression. No universal cold-build improvement is claimed.

ProtocolB uses3-photo actual SSR/hydration pages and intentionally different idiomatic settings: Imageway defaults/Picture, enhanced-img documented dynamic imports, imagetools upstream-guide width/format example. Cold complete-build medians1456.62/889.04/994.74ms respectively, final image files21/18/27. Imageway encodes9 AVIF variants then prunes them; generation cost remains included. JS/CSS gzip including Svelte21933/14706/13742 bytes; HTML separately1665/612/681. These are configuration tradeoffs, not quality-equivalent rankings. [Svelte image guide](https://svelte.dev/docs/kit/images), [imagetools guide](https://github.com/JonasKruckenberg/imagetools/blob/main/docs/guide/getting-started.md).

1440 codec encodes and480 SSIM evaluations complete; fixed quality numbers are not perceptually equal. AVIFq75 is larger than WebPq75 on this corpus, at higher SSIM and much higher encode cost. Generated CC0 categories add illustration/text/transparency/small/large/EXIF and explicit first-frame animation; preservation and policy checks are separate. Kodak sources remain local, not added as repository fixtures.

Keep the existing fixed64KiB/17472-byte WASM after a fresh fully bundled optimized-JS ablation: default LQIP complete preview6.883→6.528ms/photo, RSS181.72→179.23MiB; ThumbHash process966.31→944.71ms and RSS187.83→179.00MiB. Preserve BlurHash full-process regression1010.92→1055.83ms and all ranges. Native wrapper+artifact gzip12691 bytes versus optimized JS control5084 (file-level costs, not total package transfer). Independent Rust rebuild0.87s, no consumer compiler/browser WASM. This supports a bounded preview benefit, not general image-codec/build superiority.

Cloud production, native-provider entitlements and remote uploads remain unverified: no available authentication tokens/usual auth files for Vercel/Netlify, Wrangler unauthenticated, the Mac has no Docker executable. Actual Linux container validation subsequently passed on GitHub (see below). No cloud resource was created. Platform builds do not validate production runtime, persistence or account billing. Source/cache ancestor-directory writers remain trusted; tests are not a security certification. See ADR44/45, SECURITY.md and the deployment guide for scope and migration.

## 3.2.0 follow-up (17 December)

Version3.2.0 is public under npm latest; integrity/provenance/source and the downloaded-registry archive consumer pass. The quality/unoptimized feature increases isolated Image/Picture gzip totals from3151/3301 to3591/3780 bytes, including shared CSS with Svelte external. The1536/2000-byte stretch targets remain unmet. [Requirement audit](../docs/validation/december-2026-completion-audit.md).

Rebuilt all15 final Image/Picture/Both × preview pages on3.2.0:90 Chromium/Firefox/WebKit contexts with and without JavaScript pass, with no warning/error and at most one image HTTP request. Full page JS+CSS gzip9 (Svelte included, HTML separate) grows by428–495 bytes depending on scenario. None-preview totals: Image18530→18976, Picture20290→20780, Both20608→21103 bytes. This is measured feature cost, not a transfer-size improvement. [Full rows](results/december-2026/release-3.2.0/pages.json) retain each preview/HTML cost.

Actual Docker validation now passes in [GitHub run50135755417](https://github.com/snowly14/svelte-imageway/actions/runs/50135755417): canonical image and generated deployment using registry3.2.0, Node24.22/Sharp0.35.5, WebP640×427/14482bytes, UID1000, read-only filesystem/dropcaps, persistent disk cache across container restart, conditional304, empty HEAD, protected metrics, traversal and disallowed proxy checks. Containers/volumes/images created by the test are cleaned up. [Raw report](results/december-2026/release-3.2.0/docker.json). This proves real Linux container execution, not a production-host deployment or security certification.

Cloud access was rechecked after publication: Wrangler unauthenticated, no provider tokens or conventional CLI sessions, no connected Vercel/Netlify plugin. Netlify connection was offered for the remaining real-account validation. No paid resource has been created; [current access evidence](results/december-2026/release-3.2.0/cloud-access.json).
