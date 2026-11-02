# Coalesced result ownership — 2 November 2026

Correctness fix on the development branch; not published. Baseline: actual npm 3.1.10 archive, SHA-256 `20f882132f84ce0a9ffd3b4fa242eb87255e4912237d4b027b54fd1ecb720142`, source `04b4ec42708517249264f8f1f86c2987419c5c22`. See [ADR 37](../docs/adr/0037-coalesced-result-ownership.md).

## Protocol

Apple M4, macOS 27.0.0, Node v26.11.1. Seven alternating fresh-process pairs per case/mode, unique empty caches, native first encode and 100 single-call warmups excluded. Same synthetic fixtures as the historical processor study: chart, texture and landscape. Width 960, quality 75, no preview; prepared-source calls. Timed operations are either sequential calls or groups of eight simultaneous same-key calls. SHA-256, complete flat output metadata and disk reloads agree; exactly one encode per child and zero on reload. Peak RSS includes startup, cold encoding, warmups and final disk reload. Desktop background load and thermal state are uncontrolled. These are API cache-hit timings, not HTTP, build, resize or codec throughput.

The baseline returns one shared mutable object and payload to all eight observers. Its coalesced throughput is **not an equivalent-ownership control**. Selected code returns eight independently mutable objects/buffers. Additional copies are required to fix the bug and increase RSS for larger outputs. Ordinary single calls retain the prior payload-copy count.

## Selected local-owner implementation

| Case          | Mode      | Output bytes | 3.1.10 calls/s | Selected calls/s | Peak RSS before/after MiB |
| ------------- | --------- | -----------: | -------------: | ---------------: | ------------------------: |
| small-webp    | single    |         1580 |         30,712 |           30,079 |             141.30/141.28 |
| small-webp    | coalesced |         1580 |         53,613 |           44,298 |             141.94/142.02 |
| texture-webp  | single    |       155112 |         12,952 |           13,577 |             177.00/179.06 |
| texture-webp  | coalesced |       155112 |         37,348 |           24,972 |             139.41/194.72 |
| landscape-png | single    |       246641 |          9,295 |            9,426 |             192.03/194.31 |
| landscape-png | coalesced |       246641 |         35,429 |           14,350 |             154.73/227.50 |

Single-call medians include a small-chart regression and modest improvements on the other two cases; overlapping/noisy desktop periods do not establish a universal speedup. Coalesced large-output throughput decreases and RSS increases substantially because each observer now owns its bytes. Keep these costs visible.

[Every selected sample](results/ownership-2026-11-02/owner-flag.json).

## Rejected shared-wrapper implementation

The initial correct implementation allocated a shared wrapper and extracted an extra async method. It is replaced with a local owner flag set only in the callback that actually starts the coalesced job. The initial period used the same workload; its metadata parity check included dimensions/format, while the selected period additionally checks dominant colour and placeholder. Both metadata checks are outside timing. These are separate periods: the baseline itself changes substantially, so do not attribute cross-period absolute differences solely to code.

| Case          | Single calls/s before/wrapper | Coalesced calls/s before/wrapper |
| ------------- | ----------------------------: | -------------------------------: |
| small-webp    |                 46,786/30,779 |                    56,276/49,542 |
| texture-webp  |                 14,073/14,781 |                    39,399/25,311 |
| landscape-png |                  10,475/9,461 |                    37,302/18,418 |

[All initial samples](results/ownership-2026-11-02/initial.json) · [Rejected source patch](results/ownership-2026-11-02/rejected-wrapper.patch).

Reproduce serially after generating the existing fixtures and extracting the verified archive outside source directories:

```sh
IMAGEWAY_BENCH_BASELINE_REF=04b4ec42708517249264f8f1f86c2987419c5c22 \
  bun bench/ownership-compare.ts <3.1.10-package>/dist/node/processor.js <new-output.json>
```

The runner refuses an existing output path and saves every row incrementally. No native artifact, browser component, quality setting, API, admission limit or default concurrency changes in this task. Under-2000-byte components and build/RSS leadership remain open.
