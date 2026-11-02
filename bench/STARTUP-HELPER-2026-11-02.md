# Startup-inclusive build controls — 2 November 2026

**Benchmark correction, not a package speedup.** The common photographic helper previously imported Sharp statically, even when a child only needed its SHA helper. Build timers began after that module import, so `buildMs` excluded main-thread Sharp startup. `bench/improvements/child.ts` also imported Sharp eagerly for its histogram branch. Historical raw samples stay unchanged; historical full-process wall measurements include that startup where recorded. Their image-byte comparisons remain valid, but their build timers must not be described as full backend startup. Native math tests explicitly prepare Sharp inputs before kernel timing; their steady-state protocol is separate. [ADR 42](../docs/adr/0042-startup-inclusive-benchmarks.md).

Load Sharp lazily only in corpus preparation/environment metadata or the selected histogram mode. Build children assert/record that Sharp is absent before the timer. A fresh-process regression verifies SHA helpers leave it unloaded and explicit backend metadata collection loads it. The explicit `--preload-sharp` control reproduces the old timing exclusion; it does not claim to replay identical historical module evaluation ordering. No production source, cache marker, quality setting or worker policy changes here.

## Protocol

Frozen **unreleased source feed34d**, package metadata still 3.1.10, paired Rust artifact a2c3390c…; both baseline/candidate in the cross-tool suite point to this same package as an A/A control. Apple M4/10 logical CPUs/16 GiB/Darwin27, Node26.11.1, Sharp0.35.5/libvips8.18.7, Vite8.3.4, imagetools12.0.1/enhanced-img1.0.0. Seven rotated/reversed fresh-Node rounds per configuration/corpus, cold empty tool caches then immediate disk-warm in another fresh process. Explicit 288/384/480 integer widths, WebP q75, fit inside, no preview; competitor `quality=75`. Every image SHA/size multiset matches. Common Vite/Svelte imports remain outside buildMs; corrected buildMs includes tool/Sharp loading. Full processWall includes child startup and byte verification. RSS includes workers. OS caches unflushed, host load/thermal state uncontrolled, suites serialized.

## Logical concurrency 1/2/4

| Corpus       | Tasks | Preloaded cold/warm ms | Startup-inclusive cold/warm ms | Full cold process ms before/after | Cold peak RSS MiB before/after |
| ------------ | ----: | ---------------------: | -----------------------------: | --------------------------------: | -----------------------------: |
| photographic |     1 |           954.34/56.38 |                   975.38/71.34 |                   1141.28/1146.57 |                  250.92/248.42 |
| photographic |     2 |           533.03/55.47 |                   556.35/73.43 |                     718.05/729.07 |                  256.48/255.31 |
| photographic |     4 |           334.82/54.84 |                   356.66/71.65 |                     521.15/528.04 |                  267.78/264.81 |
| synthetic    |     1 |           142.22/33.86 |                   159.10/49.27 |                     325.59/328.28 |                  230.91/229.42 |
| synthetic    |     2 |           104.46/33.99 |                   120.32/49.50 |                     287.73/289.82 |                  243.61/244.27 |
| synthetic    |     4 |            89.31/34.06 |                   104.54/50.44 |                     273.47/275.43 |                  266.48/266.64 |

These are separate local periods on identical product code. Paying Sharp inside the timer increases the reported build latency; full-process medians change less and still vary with the host. This is not a software regression or improvement. All child flags match their intended preload setting. [Preloaded samples](results/startup-helper-2026-11-02/preloaded.json) · [Startup-inclusive samples](results/startup-helper-2026-11-02/baseline.json).

## Startup-inclusive cross-tool comparison

| Corpus       | Tool         | Cold build ms | Warm build ms | Full cold process ms | Cold peak RSS MiB |
| ------------ | ------------ | ------------: | ------------: | -------------------: | ----------------: |
| photographic | baseline     |        352.74 |         73.65 |               527.89 |            265.41 |
| photographic | candidate    |        353.98 |         73.25 |               532.92 |            264.28 |
| photographic | imagetools   |        327.86 |         64.57 |               501.99 |            246.20 |
| photographic | enhanced-img |        330.52 |         68.49 |               502.07 |            243.09 |
| synthetic    | baseline     |        105.65 |         50.71 |               277.70 |            267.25 |
| synthetic    | candidate    |        106.40 |         50.61 |               278.79 |            266.16 |
| synthetic    | imagetools   |         80.22 |         45.46 |               251.36 |            250.41 |
| synthetic    | enhanced-img |         81.32 |         47.41 |               253.75 |            250.45 |

The baseline/candidate entries are identical-code controls. Competitors still lead on this host. **No build/RSS leadership is achieved.** [Every cross-tool sample, environment/input hash and start-state flag](results/startup-helper-2026-11-02/cross-tool.json).

## Untimed startup diagnostics

A frozen package copy logs lazy Sharp import awaits, main/worker metadata, encode awaits and Worker creation/online/dispatch/results without preloading Sharp. Synchronous trace I/O and the preload observer affect timing/RSS, so these four diagnostic builds are **not performance samples**. Separate per-thread files use a shared monotonic nanosecond clock. Await durations include queuing and do not attribute native codec CPU. All 72 photographic outputs match between logical concurrency1/4 and cold/warm.

At concurrency4, the diagnostic main Sharp import spans relative **173.59→188.52 ms**. The worker is only created at **199.37 ms**, online205.38, and awaits Sharp **208.25→221.00 ms** before encoding starts222.13. Cold diagnostics count **24 main and 72 worker metadata operations**; disk-warm diagnostics count24 main and **no worker startup**. Concurrency1 shows the same sequential startup pattern. Some concurrent import awaits can share one module initialization; never interpret await counts as repeated library loads. These observations justify evaluating overlap on an empty-cache hint while keeping valid-cache builds worker-free. They do not justify bypassing metadata/decoder checks. [Complete diagnostic events and exact instrumented-file hashes](results/startup-helper-2026-11-02/diagnostics.json).

Reproduce serially on a frozen package and fresh paths:

```sh
bun bench/perf-3.1.9/build-workers.ts preloaded --workers --preload-sharp \
  --baseline=<frozen-package> --candidate=<frozen-package> --output-dir=<new-dir>
bun bench/perf-3.1.9/build-workers.ts baseline --baseline=<frozen-package> --output-dir=<new-dir>
bun bench/perf-3.1.9/build-workers.ts cross-tool \
  --baseline=<frozen-package> --candidate=<frozen-package> --output-dir=<new-dir>
bun bench/startup-overlap/profile.ts <frozen-package> <new-diagnostic.json>
```

Local lint/build/strict TypeScript/Svelte and **353 tests** pass. The corrected default-build and photographic children also execute with no Sharp preload, retaining all156/72 encoded outputs. Components remain **2945/3095 JS gzip bytes**, plus **206 CSS bytes each**; no product-size, quality, native CPU or backend throughput gain is claimed by this task.
