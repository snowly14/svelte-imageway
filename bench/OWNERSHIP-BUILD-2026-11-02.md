# Ownership-fix build and cache controls — 2 November 2026

Development branch, not published. Baseline actual npm 3.1.10 archive SHA-256 `20f882132f84ce0a9ffd3b4fa242eb87255e4912237d4b027b54fd1ecb720142`. [ADR 39](../docs/adr/0039-owned-result-cache-equivalence.md). The only changed compiled processing module is `node/processor.js`; the handler helper is outside the processing fingerprint. [Full SHA proof](results/ownership-build-2026-11-02/processing-dist-proof.json).

## Protocol

Apple M4, 10 logical CPUs, 16 GiB, Darwin 27.0.0, Node 26.11.1, Bun 1.4.3, Sharp 0.35.5/libvips 8.18.7, Vite 8.3.4, imagetools 12.0.1 and enhanced-img 1.0.0. Busy desktop with uncontrolled host/thermal state (the cross-tool period records load averages about 15/11/6). Suites run serially; OS caches are not flushed. Cold means empty tool disk caches. Seven rotated/reversed fresh-process rounds per corpus/configuration. Explicit 288/384/480 integer widths, WebP q75, fit inside, no preview; competitor directives use `quality=75`. Every encoded byte/SHA multiset must match across rounds/tools. 24 pinned Kodak photos yield 72 assets; three existing synthetic fixtures yield nine. `buildMs` includes tool import, with common Vite/Svelte imports outside the timer; peak process RSS includes workers. Individual min/max/quartiles and every environment/input hash remain in raw reports.

## Explicit logical concurrency 1/2/4

One shared physical native executor with logical Sharp concurrency 1/2/4, unchanged default. Baseline and selected periods are separate; do not interpret a difference as statistical significance. Several selected cold/warm medians regress. This is the required pre-architecture profile, not evidence for changing concurrency defaults.

| Corpus       | Tasks | Cold ms before/after | Warm ms before/after | Cold peak RSS MiB before/after |
| ------------ | ----: | -------------------: | -------------------: | -----------------------------: |
| photographic |     1 |      1028.60/1041.20 |          62.35/63.52 |                  251.45/251.08 |
| photographic |     2 |        571.55/573.65 |          61.69/62.61 |                  257.97/258.14 |
| photographic |     4 |        362.91/364.33 |          61.93/63.04 |                  271.78/267.34 |
| synthetic    |     1 |        157.10/160.25 |          39.28/39.29 |                  229.66/231.05 |
| synthetic    |     2 |        116.81/117.62 |          39.18/38.74 |                  242.23/244.14 |
| synthetic    |     4 |        101.33/100.73 |          39.29/38.91 |                  267.27/269.33 |

[All baseline samples](results/ownership-build-2026-11-02/baseline.json) · [All selected samples](results/ownership-build-2026-11-02/selected.json). These periods precede the exact-source cache alias; the alias only changes the compatible revision marker and cache reuse, not scheduling/encoding.

## Separate equal-output tool comparison

Tools use their native default concurrency here.

| Corpus       | Tool         | Cold ms | Warm ms | Cold peak RSS MiB |
| ------------ | ------------ | ------: | ------: | ----------------: |
| photographic | baseline     |  351.45 |   60.46 |            270.42 |
| photographic | candidate    |  346.61 |   60.18 |            267.92 |
| photographic | imagetools   |  314.22 |   52.49 |            245.61 |
| photographic | enhanced-img |  322.15 |   54.99 |            244.42 |
| synthetic    | baseline     |   96.11 |   37.06 |            267.42 |
| synthetic    | candidate    |   94.90 |   36.50 |            272.33 |
| synthetic    | imagetools   |   67.45 |   32.22 |            250.86 |
| synthetic    | enhanced-img |   68.99 |   34.30 |            251.69 |

Both competitors remain ahead in time and cold RSS. The selected synthetic cold RSS regresses versus the preceding package. The tiny baseline/candidate timing differences do not establish a general build gain. [Every cross-tool sample](results/ownership-build-2026-11-02/cross-tool.json).

## Actual-archive cache transition

Ordinary imports use default multi-format/preview settings for all 24 photos. Seven trials per period each run four fresh Node builds against one shared cache: baseline cold, baseline warm, first upgraded build, upgraded warm. Source/codec/configuration and expiry requirements remain unchanged. Image bytes/SHA multisets agree in every build.

| Separate period  | Baseline warm ms | First upgrade ms | Subsequent warm ms | Transform/preview entries after upgrade |
| ---------------- | ---------------: | ---------------: | -----------------: | --------------------------------------: |
| invalidated      |            92.13 |          5928.24 |              90.13 |                                  396/48 |
| owned-compatible |            86.48 |            85.88 |              85.70 |                                  198/24 |

Without the alias, the first upgraded build re-encodes and doubles 198/24 cache entries to 396/48. With the exact reviewed hash alias, all 222 original file paths/sizes/nanosecond mtimes and 156 image URLs/bytes remain unchanged. One extra hot pair preserves **all 158 outputs**, including generated JS/HTML, plus cache metadata. This measures valid-cache reuse, not a cold-build/codec speedup; baseline cold itself differs between the two local periods. Unknown processing trees still invalidate. Edge retains its policy-bound v2 namespace; stricter policies/legacy keys still miss.

[Invalidating period](results/ownership-build-2026-11-02/invalidated.json) · [Compatible period](results/ownership-build-2026-11-02/owned-compatible.json) · [Complete output/cache parity](results/ownership-build-2026-11-02/complete-output-parity.json).

Reproduce serially with a verified archive and fresh output directory/study names:

```sh
bun bench/perf-3.1.9/build-workers.ts baseline --baseline=<3.1.10-package> --output-dir=<new-dir>
bun bench/perf-3.1.9/build-workers.ts selected --workers --baseline=<3.1.10-package> --output-dir=<new-dir>
bun bench/perf-3.1.9/build-workers.ts cross-tool --baseline=<3.1.10-package> --output-dir=<new-dir>
bun bench/perf-3.1.9/upgrade.ts --study=owned-compatible --expect-reuse \
  --baseline=<3.1.10-package> --candidate=packages/svelte-imageway --output-dir=<new-dir>
```

The invalidating control uses commit `5501da4` before adding the alias; the selected revision is the exact implementation `84531aae…` mapped to the existing `b20ae906…` cache revision. Do not remove the alias in a consumer installation merely to rerun a control. Under-2000-byte components, codec improvements and build/RSS leadership remain open.
