# Contributing

Use Bun 1.4.3 and an LTS Node runtime (CI: 22.23.3 and 24.22.0). Do not commit generated dist, local caches, credentials or personal browser profiles.

```sh
bun install
bun run check
bun run format:check
bun run package:check
bun run check:budget
```

`bun run build:components && bun run test:e2e` requires installed Playwright browsers. Service tests additionally require local Wrangler bindings and Docker fixtures. Benchmarks have a separate protocol in bench/README.md; keep raw measurements and disclose misses.

Use Conventional Commits. Husky runs formatting on staged files and commitlint on commit messages; install hooks with `bun run prepare`. Add a Changeset (`bun run changeset`) for a user-visible package change. Comments/public API docs are English. Svelte 5 runes/snippets only.

Reproduce a bug first, add a meaningful behavioral regression when appropriate, and run the relevant gate. Keep browser/server boundaries and admission limits intact. Document API/runtime tradeoffs in an ADR. No telemetry, billed deployment or source-media deletion by default.

The website in extras/ is deferred and excluded from active work. README and package changes take priority. See RELEASE.md for release identity, provenance and preview acceptance limits.

The preview kernel ships precompiled; ordinary installs require no Rust toolchain. Contributors changing `native/blurhash/lib.rs` need Rust 1.99.0 with the `wasm32-unknown-unknown` target. Run `bun run native:rebuild` to update the artifact and fingerprint manifest, then `bun run native:verify` for an independent byte-identical rebuild. Normal `bun run build` verifies fingerprints without invoking Rust. CI independently rebuilds on Linux. Preserve fixed 64 KiB memory and host/native dimension checks; add compatibility tests and an ADR for each new native surface. See [ADR 20](docs/adr/0020-native-preview-colour-and-lazy-build-tools.md) for histogram behavior and Sharp fallback, and [ADR 21](docs/adr/0021-direct-components-and-native-thumbhash.md) for ThumbHash arithmetic/ownership and component lifecycle constraints. Keep third-party algorithm notices in the shipped preview notice.

[ADR 22](docs/adr/0022-native-thumbhash-display-previews.md) covers native ThumbHash decoding, fixed-size PNG assembly and checksum bounds. Contributor build commands and the fixed-memory ABI checks remain the same. Keep the pinned JS reference in development dependencies for byte parity. `bun run check:2000` checks the requested complete-entry JS stretch target (Svelte externalized); it intentionally fails until both entries are below 2000 gzip bytes. Regression budgets and CSS totals are separate gates.

[ADR 23](docs/adr/0023-bounded-blurhash-display-decoding.md) covers the fixed 4x3 BlurHash display decoder, lazy gamma tables and exact rounding-boundary fallback. The same Rust 1.99.0 rebuild commands apply; independent compilation now treats Rust warnings as errors. Preserve the pinned JS development reference and differential/boundary tests when changing any numeric path.

[ADR 24](docs/adr/0024-private-shared-build-inputs.md) documents private shared backing stores for finite-build prepared sources. This uses Node worker/memory primitives and adds no native build step. Never expose or mutate a prepared backing store; retain runtime source isolation, logical queue byte limits and worker termination deadlines. The dated [worker benchmark](bench/BUILD-WORKERS-3.1.4.md) includes explicit child-cwd cache isolation and all original/regressed results.

[ADR 25](docs/adr/0025-lazy-client-lookups.md) covers lazy client registry/provider reads. It adds no native build steps. Keep first-read allocation checks in a fresh realm, exact provider/attribute contracts and complete per-file JS+CSS measurements. The [client study](bench/CLIENT-LOOKUP-3.1.5.md) retains the actual Image-page regression; Node timings are not browser-rendering claims.

[ADR 26](docs/adr/0026-unreserved-canonical-query.md) documents exact canonical-query optimization and its measured memory/size costs. It adds no native build steps. Preserve URIError on malformed UTF16, negative-character checks for trailing newlines, UTF16 key order, getter coercion and signature omission. Keep independent controls and every original benchmark period.

[ADR 27](docs/adr/0027-bounded-column-projection.md) covers bounded linear-RGB column reuse and exact coefficient-bit tests. No native ABI or build command changes; the 96-double scratch fits inside the existing fixed stack. Keep optimized JS ablations when measuring Rust gains and count host copies/owned strings. See the [3.1.7 study](bench/COLUMN-PROJECTION-3.1.7.md) for reproduction and retained failed alternatives.

[ADR 28](docs/adr/0028-component-owned-metadata-and-styles.md) covers component-only props and namespaced shared CSS. Count standalone and combined JS/CSS; ensure headless imports emit no CSS and both declaration-resolution modes pass without consumer type files.

[ADR 29](docs/adr/0029-bounded-sparse-colour-and-row-checksums.md) covers the bounded sparse histogram and row-deferred Adler checksum. The same Rust 1.99.0 commands apply: `rustup target add wasm32-unknown-unknown`, `bun run native:rebuild`, then `bun run native:verify`. No new native surface or ABI is added. Preserve all quantization thresholds, ties/reset interleavings, white-PNG carry cases, fixed memory and independent JS references. Always include optimized JS controls, FFI/copies and complete Sharp-preview costs.

[ADR 30](docs/adr/0030-private-vite-native-executor.md) covers the Vite-only shared native executor. It adds no Rust or consumer build step. Package the compiled `build-worker.js`; retain fault/deadline tests, real-worker termination/recovery, runtime isolation and byte-identical build gates. Record logical transform concurrency separately from physical worker count in benchmarks. Default multi-format imports and explicit WebP comparisons are separate studies; never discard a regressing period.

[ADR 31](docs/adr/0031-preview-clone-and-component-size.md) covers clone avoidance, responsive attributes and cached-load events. Keep the preview-enabled reference path and byte/metadata parity; the default multi-format cold-build regression is part of the evidence. No Rust build step or native ABI changed. Count all JS/CSS files, standalone/combined pages and headless output; retain the failed specialized-component experiments.

[ADR 32](docs/adr/0032-reviewed-cache-equivalence.md) documents one exact full-tree fingerprint equivalence to the 3.1.8 cache revision. Every other fingerprint invalidates normally. Do not add aliases without reviewing the complete processing/security diff and proving image, preview, URL and cache-policy equivalence. Preserve the tests that simulate a later processing change and stricter cache policies.

[ADR 33](docs/adr/0033-sliced-png-crc.md) documents slicing-by-four PNG CRC inside the existing Rust ABI. Preserve all 1024 dimension pairs, zero/white/random PNG byte identity, invalid-dimension output ownership, and fixed-memory checks. `bun run native:rebuild` and `bun run native:verify` remain the only contributor rebuild/verification commands. `node bench/native-png-crc.mjs` compares previous Rust and optimized JS controls including owned output; its setup timings include artifact retrieval and do not compare cold compilation. Full-preview results remain separate.

The November signature/AVIF/native-PNG benchmark commands accept `--output=.local/repeat.json` for fresh runs. Keep the tracked original samples; existing output files are rejected rather than overwritten. The native PNG control requires the public 3.1.9 Git commit in local history.

[ADR 34](docs/adr/0034-lazy-svg-validator.md) explains synchronous deferred loading of Saxes through Node createRequire. Keep first-SVG and fresh-process module-load tests; all SVG security validation must still run before decoding. Photographic startup and first-SVG cost are separate measurements. The parser remains a required declared dependency.

[ADR 35](docs/adr/0035-policy-bound-edge-cache.md) binds Edge entries to owned configuration and a new namespace. [ADR 36](docs/adr/0036-reviewed-node-cache-and-edge-namespace.md) documents the exact November Node cache equivalence; legacy Edge entries must still miss. Processing fingerprints recursively include TS/WASM files under core/node/edge, preserve path order, and reject source symlinks. Never extend the compatibility map without output/metadata, source/codec/configuration/expiry and Edge namespace proofs. Existing build commands regenerate the revision automatically.

[ADR 41](docs/adr/0041-paired-rust-projections.md) pairs independent BlurHash coefficients with strict f64x2 operations. Keep every lane's scalar accumulation order, all 1024 shape coefficient-bit gates, fixed 64 KiB memory and dynamic pointer getters; linked offsets can change. The same Rust 1.99.0 `native:rebuild` / `native:verify` commands and existing Linux rebuild CI apply. Node 22/24/26 and Bun runtime gates plus the optimized column-JS control are recorded in the [SIMD study](bench/COLUMN-SIMD-2026-11-02.md). Its isolated `prepare.ts` helper verifies historical artifact hashes without touching tracked files. Consumers still install the precompiled artifact without Rust; no native code reaches browser bundles.
