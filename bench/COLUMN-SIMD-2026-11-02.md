# Paired Rust projection coefficients — 2 November 2026

Development branch, not published. [ADR 41](../docs/adr/0041-paired-rust-projections.md). Baseline actual npm 3.1.10 archive SHA-256 `20f882132f84ce0a9ffd3b4fa242eb87255e4912237d4b027b54fd1ecb720142`, native SHA-256 `43c6d765…`. The pre-change explicit concurrency 1/2/4 and cross-tool profile is recorded in the [ownership build study](OWNERSHIP-BUILD-2026-11-02.md); build/RSS leadership remains open.

## Protocol and controls

Apple M4, 10 logical CPUs, 16 GiB, Darwin 27.0.0, Node 26.11.1 and Bun 1.4.3; dependencies pinned. Seven rotated/reversed fresh-process sets on all 24 pinned Kodak photos. Encode-only tests decode <=32×32 RGBA before timing, warm 25 batches, then time 5000 batches/120000 complete hashes. All host validation, input copies, native calls, quantization/base83 and owned strings are included. The optimized JS control reuses the same 96-double linear-RGB column, exact arithmetic order and ASCII packer; it reads input directly and has no WASM crossing/copy. Encode-only JS does not load a native module. Init and first 24 hashes are separate. Sharp is explicitly available before native-preview initialization timing; these are not full backend-import startup measurements. Full preview uses the actual Sharp/decode32/colour/hash/native-display/WebP20 path, one warm batch and 72 timed complete outputs; its JS control replaces only encode, retaining identical native colour/display. Every hash/complete JSON digest must match. LQIP is an unchanged-path control. Peak RSS includes setup/Sharp input preparation, init, warmup and timing. Serial suites; uncontrolled desktop load/thermal state. These are preview calculations, not image codec/HTTP/build rankings.

## Rejected channel-pair prototype

Pairing red/green channels after column conversion saves 331 WASM bytes but does not provide a useful CPU gain: Node scalar/JS/RG medians **4.577/13.530/4.574 µs**, Bun **5.010/7.926/5.123 µs**. Bun regresses. Its complete Node BlurHash preview also regresses **5.00868→5.03406 ms**. Do not select a native rewrite from a single trial or artifact size alone.

[Every rejected Node sample](results/column-simd-2026-11-02/node-prototype.json) · [Bun](results/column-simd-2026-11-02/bun-prototype.json) · [Source patch](results/column-simd-2026-11-02/prototype.patch) · [All exploratory single trials](results/column-simd-2026-11-02/initial-trials.json). The initial parity file predates explicit runtime/pointer metadata; the selected layout gates below record both.

## Selected coefficient-pair implementation

Pair horizontal coefficients 0/1 and 2/3, preserving each independent lane's scalar x/y order and normalization. Reuse one RGB value across two different basis values. Use strict separate f64x2 multiplication/addition, with no relaxed SIMD or approximate/reassociated arithmetic. Scratch remains the same bounded column; exports/imports and pointer-function ABI remain unchanged. Some linked scratch offsets move by 24 bytes; the host reads pointer functions instead of hardcoding addresses.

| Runtime   | Variant | Complete hash µs | Init ms | First 24 hashes ms | Peak RSS MiB |
| --------- | ------- | ---------------: | ------: | -----------------: | -----------: |
| v26.11.1  | scalar  |            4.581 |   0.835 |              0.877 |       127.20 |
| v26.11.1  | js      |           13.459 |   1.166 |              3.160 |       128.47 |
| v26.11.1  | simd    |            3.702 |   0.848 |              0.642 |       127.42 |
| Bun 1.4.3 | scalar  |            5.023 |   1.489 |              0.970 |        50.55 |
| Bun 1.4.3 | js      |            7.937 |   0.717 |              2.196 |        48.28 |
| Bun 1.4.3 | simd    |            3.629 |   1.476 |              0.734 |        50.69 |

Selected projection/hash time decreases about **19.2% under Node** and **27.7% under Bun** relative to scalar Rust, on this host. Node peak encode RSS rises about 0.22 MiB; Bun rises about 0.14 MiB and remains above pure JS. Node initialization rises slightly. No whole-process memory reduction or universal platform speedup is established. The precompiled module shrinks **17983→17472 bytes** (−511), fixed memory **65536 bytes**, zero imports and identical exports. Selected SHA-256 `a2c3390cfc090af52d91c075e5e4da100351f608d80b10215ba5bfc5fdc5ef0f`. Independent `native:verify` and a fresh isolated contributor-script compile both reproduce it.

[Every selected Node sample](results/column-simd-2026-11-02/node-paired.json) · [Bun](results/column-simd-2026-11-02/bun-paired.json) · [Prototype source patch](results/column-simd-2026-11-02/paired.patch) · [Final source/native/rebuild proof](results/column-simd-2026-11-02/processing-dist-proof.json). The final source adds safety comments to the prototype and produces the same artifact.

## Complete Sharp previews and retained costs

| Node preview | Scalar Rust ms | Optimized projection-JS ms | Selected Rust ms |
| ------------ | -------------: | -------------------------: | ---------------: |
| blurhash     |        5.05437 |                    5.05155 |          5.02672 |
| lqip         |        5.27594 |                          — |          5.26909 |

Full BlurHash preview ranges overlap and the unchanged LQIP control varies too. A <1 µs projection improvement cannot explain the ~28 µs complete-preview median difference. No large end-to-end gain, faster image encoding, perceptual improvement or HTTP/build ranking is claimed. Full BlurHash peak RSS rises **130.84→130.97 MiB**; all initialization/first-batch/RSS samples remain in the raw reports.

## Exactness, runtime and cache gates

For every 1..32 width/height pair, zero/white/deterministic-random RGBA preserves all **36 coefficient bit patterns** and owned hashes against old Rust and optimized JS: 3072 cases. Six invalid raw dimensions per artifact reject without changing output. Memory growth fails. The host unit gate now covers all 1024 shapes against the independent scalar projection expression. Existing gamma boundaries, PNG, hash-reference, ownership and resource-limit tests remain. Selected layout/runtime proofs: [Node 22](results/column-simd-2026-11-02/node22-layout-parity.json), [Node 24](results/column-simd-2026-11-02/node24-layout-parity.json), [Node 26](results/column-simd-2026-11-02/node26-layout-parity.json), [Bun](results/column-simd-2026-11-02/bun-layout-parity.json).

Only `node/processor.js` (already-reviewed ownership fix) and `node/blurhash.wasm` differ among compiled core/Node/Edge files versus the actual archive. Codec/source/config/expiry/limits, metadata/serialization and Edge v2 policy handling remain unchanged. Alias only the exact complete TS/WASM fingerprint `925a9561…` to the reviewed `b20ae906…` revision; future/individual-character/nested-source mutations still invalidate. Seven ordinary-import upgrade trials preserve all 222 cache files and 156 image paths/bytes; an extra hot pair verifies every one of 158 emitted files including JS/HTML and unchanged cache metadata.

| Separate cache period | Baseline warm ms | First upgraded ms | Subsequent warm ms | Entries transform/preview |
| --------------------- | ---------------: | ----------------: | -----------------: | ------------------------: |
| simd-unmapped         |            85.01 |           5511.06 |              84.29 |                    396/48 |
| simd-compatible       |            80.69 |             81.91 |              80.77 |                    198/24 |

This prevents unnecessary re-encoding of valid caches; it is not a cold-build/codec gain. Both separate periods and their baseline variation remain: [unmapped](results/column-simd-2026-11-02/simd-unmapped.json), [compatible](results/column-simd-2026-11-02/simd-compatible.json), [all output/cache files](results/column-simd-2026-11-02/complete-output-parity.json).

## Reproduce

Contributors need the existing Rust 1.99.0/wasm32 target. Consumers do not. Extract the verified 3.1.10 npm archive, then run serially with fresh paths:

```sh
bun run native:verify
bun bench/column-simd/prepare.ts <3.1.10-package> .local/repeat-simd
node bench/column-simd/parity.ts <3.1.10-package>/dist/node/blurhash.wasm \
  .local/repeat-simd/simd/package/dist/node/blurhash.wasm <new-parity.json>
bun bench/column-simd/run.ts node <3.1.10-package> \
  .local/repeat-simd/simd/package .local/repeat-simd/js/package <new-node.json>
bun bench/column-simd/run.ts /path/to/bun <3.1.10-package> \
  .local/repeat-simd/simd/package .local/repeat-simd/js/package <new-bun.json> encode-only
```

The preparation script refuses an existing directory, verifies baseline/candidate artifact hashes, records source/compiler proof and writes only isolated experimental packages. Optional third argument selects the matching Rust source in a historical checkout. Runners refuse existing output files and retain samples incrementally. Full local lint/build/types/Svelte, **352 tests**, package/type exports, both component regression budgets and independent Rust rebuild pass. Complete components remain **2945/3095 JS gzip bytes** plus **206 CSS each**, with no browser WASM. **Under 2000 bytes and build/RSS leadership remain open.**
