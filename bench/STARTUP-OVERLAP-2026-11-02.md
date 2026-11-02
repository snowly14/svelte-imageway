# Cold worker/backend startup overlap — 2 November 2026

Development branch, not published. [ADR 43](../docs/adr/0043-cold-build-startup-overlap.md). Baseline is frozen unreleased source `feed34d`, with the same paired Rust artifact `a2c3390c…`; the only selected processing changes are the private build warmup/protocol and missing-cache scheduling hint. [Compiled-file proof](results/startup-overlap-2026-11-02/processing-dist-proof.json). Public/runtime API, source/codec/config/expiry/decoding limits, quality and image bytes remain unchanged.

## Protocol

Use the [corrected startup-inclusive harness](STARTUP-HELPER-2026-11-02.md): fresh Node26.11.1, Apple M4/10 logical CPUs/16GiB/Darwin27, pinned Vite8.3.4/Sharp0.35.5, imagetools12.0.1/enhanced-img1.0.0. Seven rotated/reversed rounds per corpus/configuration, cold empty tool cache then fresh-process disk-warm; common Vite/Svelte imports outside buildMs, tool/Sharp loading inside. Child start-state guards prohibit hidden Sharp preload. Full processWall includes Node/common setup and byte verification. OS caches unflushed; serialized suites, uncontrolled desktop load/thermal state. Explicit WebP comparisons use 288/384/480 integer widths/q75/fit inside/no preview; every SHA/byte multiset must agree across all tools/configurations. Ordinary-import default multi-format/LQIP trials are separate, with all156 original/generated images checked.

## Selected missing-path hint

Prewarm backend import only after a validated first raster and only when a single lstat finds no transform-cache path. Existing paths conservatively skip it; there is no directory traversal or trust in a cache entry. One hint per build, reset for watch/reused plugin builds. Parent metadata/config/prepared-source setup overlaps warmup; await its typed acknowledgement before dispatching images. Warmup carries no source bytes and performs no decode. It shares bounded permits/deadlines, hard termination/recovery and idle expiry with real work. Runtime admission is unchanged.

| Corpus       | Tool         | Cold ms | Warm ms | Full cold process ms | Cold RSS MiB |
| ------------ | ------------ | ------: | ------: | -------------------: | -----------: |
| photographic | baseline     |  354.97 |   72.95 |               530.21 |       265.88 |
| photographic | candidate    |  337.96 |   72.98 |               514.76 |       264.88 |
| photographic | imagetools   |  323.42 |   64.16 |               497.92 |       241.48 |
| photographic | enhanced-img |  329.32 |   66.32 |               506.07 |       242.28 |
| synthetic    | baseline     |  107.27 |   50.56 |               280.11 |       268.69 |
| synthetic    | candidate    |   93.94 |   50.25 |               267.17 |       265.70 |
| synthetic    | imagetools   |   80.73 |   45.11 |               254.20 |       249.77 |
| synthetic    | enhanced-img |   81.95 |   47.56 |               254.74 |       253.42 |

Photographic cold decreases about 4.8%; synthetic about 12.4% in this local period. Photographic warm is essentially unchanged; default multi-format retains a slight warm regression below. Both competitors still lead in time/RSS. **No build/RSS market leadership is claimed.** [All selected cross-tool samples](results/startup-overlap-2026-11-02/missing-cross.json).

The explicit 1/2/4 pre-change profile is in the startup-helper study. Its matching selected logical-concurrency profile follows. These are separate periods; no causal inference from cross-period absolute deltas.

| Corpus       | Tasks | Baseline cold/warm ms | Selected cold/warm ms | Selected cold RSS MiB |
| ------------ | ----: | --------------------: | --------------------: | --------------------: |
| photographic |     1 |          975.38/71.34 |          959.24/71.76 |                247.73 |
| photographic |     2 |          556.35/73.43 |          537.30/72.07 |                254.97 |
| photographic |     4 |          356.66/71.65 |          337.50/71.88 |                266.48 |
| synthetic    |     1 |          159.10/49.27 |          146.05/49.37 |                231.38 |
| synthetic    |     2 |          120.32/49.50 |          109.05/50.05 |                242.20 |
| synthetic    |     4 |          104.54/50.44 |           91.91/49.63 |                265.56 |

[Every selected logical-worker sample](results/startup-overlap-2026-11-02/missing-workers.json); default concurrency remains unchanged.

## Default multi-format and retained alternatives

| Separate seven-pair period | Variant   | Cold ms | Warm ms | Cold RSS MiB |
| -------------------------- | --------- | ------: | ------: | -----------: |
| default                    | baseline  | 5496.18 |  107.02 |       423.06 |
| default                    | candidate | 5473.16 |  103.05 |       421.50 |
| default-missing            | baseline  | 5502.98 |   97.13 |       420.86 |
| default-missing            | candidate | 5479.84 |   98.26 |       418.89 |

`default` uses the bounded directory-scan hint; `default-missing` uses the selected one-call existence hint. They are separate local periods, including different baseline timing. The selected default cold difference is only ~23 ms out of 5.5 s; warm rises 97.13→98.26 ms with overlapping ranges. Do not claim a large default-pipeline or cached-build improvement. [Initial default samples](results/startup-overlap-2026-11-02/default.json) · [Selected default samples](results/startup-overlap-2026-11-02/default-missing.json).

The first scan/early-await variant measured photo 351.32→341.93 ms cold but 71.67→72.49 ms warm and 264.72→267.30 MiB cold RSS. Moving the await after parent setup yields 352.34→337.60 ms cold in another period, while the scan still adds avoidable IO and synthetic warm regresses 49.90→51.12 ms. Preserve both periods: [early](results/startup-overlap-2026-11-02/cross-tool.json), [late await](results/startup-overlap-2026-11-02/cross-final.json), their matching worker matrices, and [the late-await](results/startup-overlap-2026-11-02/late-await.patch)/[missing-path](results/startup-overlap-2026-11-02/missing-path-hint.patch) source changes. Differences between periods are not attributed solely to code.

## Lifecycle, diagnostic and cache proofs

Actual protocol tests cover coalesced initialization, queued transforms, distinct acknowledgement/payload types, backend errors, invalid deadlines, timeout plus peer termination barriers, recovery, real input-byte rejection and byte-identical output. Reusing one Vite plugin for another build rechecks cache presence and avoids warmup. Full lint/build/types/Svelte and **363 tests** pass.

Untimed frozen-copy traces retain **24 main/72 worker metadata operations**, with 73 dispatches for one source-free warmup plus 72 transforms. Warm builds contain no worker creation. At concurrency4, parent Sharp starts relative 174.18 ms; worker construction starts 177.75 while it is loading. The first encode starts 205.25 ms (~31.07ms after the first parent import attempt), versus~48.54ms in the earlier untimed baseline trace. Observer IO and host load affect these diagnostic spans; they are not benchmark samples or native CPU attribution. [All selected events/probe hashes](results/startup-overlap-2026-11-02/selected-diagnostics.json).

Only the exact reviewed processing hash `a78dd892…` shares the previous cache revision. Seven actual npm3.1.10 archive transitions preserve all 198 transform/24 preview files by path/size/nanosecond mtime plus 156 image paths/bytes; an extra hot pair preserves all 158 outputs including JS/HTML. First upgrade 95.91 ms, baseline warm 96.33 ms in the corrected startup-inclusive setup. This is valid-cache reuse, not cold encoding. Edge keeps its owned-policy v2 namespace; unknown source mutations still invalidate. [Every upgrade trial](results/startup-overlap-2026-11-02/warmup-compatible.json) · [Complete output/cache parity](results/startup-overlap-2026-11-02/complete-output-parity.json).

Reproduce serially with the frozen pre-change package and fresh paths:

```sh
bun bench/perf-3.1.9/build-workers.ts missing-workers --workers --baseline=<feed34d-package> --output-dir=<new-dir>
bun bench/perf-3.1.9/build-workers.ts missing-cross --baseline=<feed34d-package> --output-dir=<new-dir>
bun bench/perf-3.1.9/automatic.ts --study=default-missing --pairs=7 \
  --baseline=<feed34d-package> --candidate=packages/svelte-imageway --output-dir=<new-dir>
bun bench/startup-overlap/profile.ts packages/svelte-imageway <new-diagnostic.json>
```

No new Rust/consumer build step, hidden browser code, quality setting or public option. The native artifact remains 17472 bytes/fixed 64 KiB. Complete Image/Picture targets remain above 2000 JS gzip bytes.
