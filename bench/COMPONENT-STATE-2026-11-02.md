# Shared component state — 2 November 2026

Development branch, not published. Baseline actual npm 3.1.10 SHA-256 `20f882132f84ce0a9ffd3b4fa242eb87255e4912237d4b027b54fd1ecb720142`; all compiler/dependency versions pinned. Apple M4, Darwin 27.0.0, Node 26.11.1, Svelte 5.57.2, Vite 8.3.4. [ADR 40](../docs/adr/0040-component-state.md).

Image/Picture use one reactive integer with independent ready/reveal/failure bits instead of three separate signals. No prop, snippet, event, style, provider, preview, preload or SSR/no-JS behavior is removed. This only reduces internal bookkeeping.

## Complete sizes

Svelte is externalized for these isolated library entries; gzip9 sums every JS and CSS file. The same-workspace baseline temporarily restores the original component source at the canonical paths, rebuilds, measures, then restores/rebuilds selected source even if a command fails. This isolates code changes from emitted module-path/region text. A separately retained archive-path control is 2965/3114 JS bytes before and 2945/3095 after; do not mix that larger apparent saving with the same-workspace deltas below.

| Entry   | JS gzip before/after | CSS gzip before/after | Total gzip before/after |
| ------- | -------------------: | --------------------: | ----------------------: |
| image   |            2951/2945 |               206/206 |               3157/3151 |
| picture |            3097/3095 |               206/206 |               3303/3301 |

**Under 2000 bytes remains unmet.** [Both controls and exact source hashes](results/component-state-2026-11-02/isolated-sizes.json).

Actual ordinary-import Image/Picture/Both pages use seven alternating fresh-process build pairs, counting Svelte and all emitted JS/CSS separately. Image asset SHA/size multisets must match every build; no server WASM appears in client bundles. Six strict hydration/no-JS fixtures also verify selected image download, useful markup and preload.

| Page    | Total gzip before | Total gzip after | Delta |
| ------- | ----------------: | ---------------: | ----: |
| Image   |             18522 |            18516 |    -6 |
| Picture |             20296 |            20284 |   -12 |
| Both    |             20626 |            20608 |   -18 |

[Every client build](results/component-state-2026-11-02/clients.json) · [Strict client/no-JS validation](results/component-state-2026-11-02/client-validation.json). Differences from historical page sizes include build/registration fingerprints; the before/after pairs here share the same current harness.

## Complete SSR and lifecycle validation

Each SSR App contains 24 Images, 24 Pictures or 24 pairs with real snippets, native attributes, previews, priority preload and size shorthand. Seven alternating fresh-process pairs, 100 warm App renders then 500 timed renders, consuming complete HTML including allocations. Complete HTML SHA must match byte-for-byte without normalization. All timings are µs per App, not per-image or browser rendering. Background desktop load/thermal state are uncontrolled.

| SSR App | Before µs | After µs |
| ------- | --------: | -------: |
| Image   |    78.638 |   77.512 |
| Picture |    84.842 |   85.276 |
| Both    |   154.678 |  153.854 |

Picture SSR regresses slightly; overlapping ranges do not establish a general rendering improvement. [Every SSR sample](results/component-state-2026-11-02/ssr.json).

The real Chromium/WebKit suite passes 14 cases, with four optional external-service skips. It now also dispatches an error after a successful load and checks preserved ready state, error snippet, cached-load recovery and native callback receiver. Existing dynamic-src, no-JS, preload, reduced-motion and cached reveal checks remain. Firefox is reserved for the release CI gate. [Suite stats](results/component-state-2026-11-02/browser-suite.json). Full lint/build/strict TS/Svelte and 351 unit/security tests pass.

Reproduce serially:

```sh
bun scripts/bundle-budget.ts
bun scripts/bundle-budget.ts --picture
bun bench/perf-3.1.9/client.ts --baseline=<3.1.10-package> --output-dir=<new-dir>
bun bench/perf-3.1.9/verify-client.ts --output-dir=<new-dir>
bun bench/perf-3.1.9/ssr.ts --baseline=<3.1.10-package> --output-dir=<new-dir>
bun run build:components
bun run test:e2e -- --project=chromium --project=webkit
```

No processing/native/cache key changes in this task. No stripped component, hidden lazy chunk, browser WASM or new public configuration flag.
