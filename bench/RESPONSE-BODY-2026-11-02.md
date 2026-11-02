# Fetch response body copies — 2 November 2026

Development-branch result, not published. [ADR 38](../docs/adr/0038-fetch-body-view.md).

Apple M4, Darwin 27.0.0. Seven alternating fresh-process pairs per size/runtime; 100 warmups, then sequential `new Response(body).arrayBuffer()` including Fetch body snapshot and consumption. Padded source buffers have nonzero offsets. Both variants pass complete byte comparisons and twelve empty/large/shared-memory mutation gates outside timing. Body length and endpoint checksum are checked inside timing. Peak RSS includes startup, safety checks, warmups and measured consumption. Desktop background load/thermal state are uncontrolled. Do not compare Node/Bun as a runtime ranking or infer HTTP/codec/build rates from this microbenchmark.

The previous path copies before constructing Response. The selected path creates an exact-range ordinary ArrayBuffer view; Response performs its own snapshot. Shared backing memory still gets an explicit owned copy. The same snapshot gates pass on Node 22.23.3, 24.22.0, 26.11.1 and Bun 1.4.3. Pooled-buffer/unit checks additionally guard against leaking bytes before or after the selected view. [Runtime and source proof](results/response-body-2026-11-02/semantics.json).

| Runtime   | Body bytes | Copy µs/body | View µs/body | Peak RSS copy/view MiB |
| --------- | ---------: | -----------: | -----------: | ---------------------: |
| v26.11.1  |      16384 |        6.594 |        6.148 |          141.69/158.98 |
| v26.11.1  |     131072 |       33.675 |       28.437 |          216.58/208.25 |
| v26.11.1  |    1048576 |      190.984 |      156.228 |          248.67/241.98 |
| Bun 1.4.3 |      16384 |        1.715 |        1.287 |            23.58/21.30 |
| Bun 1.4.3 |     131072 |       10.527 |        6.647 |            45.19/33.08 |
| Bun 1.4.3 |    1048576 |       90.509 |       40.917 |            47.17/37.05 |

**Retained regression:** the Node 16 KiB view median peak RSS is higher despite fewer explicit copies. GC/allocator high-water marks are not equivalent to allocation counts or a hard RSS cap. All samples remain recorded: [Node](results/response-body-2026-11-02/node.json), [Bun](results/response-body-2026-11-02/bun.json).

## Complete HTTP handler

The before control is the validated ownership-fix commit `a703383`, frozen before changing response construction; both variants therefore return independent coalesced processor results. This isolates the handler view instead of attributing an ownership change to it. Seven alternating fresh Node 26.11.1 servers, unique empty caches, one first request, 30 warm requests, then 1000 requests at concurrency four. The actual Node HTTP adapter streams the Fetch body. Every response is SHA-256 checked; both variants use their built-in source/output cache. 640px q75 WebP from the existing synthetic landscape fixture, 14482 output bytes. TTFB includes the local client/server stack; burst timing includes full consumption and client SHA-256.

| HTTP median      |      Copy |      View |
| ---------------- | --------: | --------: |
| First TTFB ms    |    72.532 |    71.172 |
| Warm TTFB ms     |     0.242 |     0.236 |
| Burst requests/s | 13274.593 | 13522.064 |
| Peak RSS MiB     |   166.062 |   165.203 |

The small local HTTP difference does not establish a broad throughput guarantee or faster encoding. [All HTTP samples, response digests and metrics](results/response-body-2026-11-02/http-owned-control.json). HEAD/304 remain bodyless; their existing authorization/cache/accounting tests remain required.

Reproduce serially:

```sh
bun bench/response-body.ts node <new-node-result.json>
bun bench/response-body.ts /path/to/bun <new-bun-result.json>
IMAGEWAY_BENCH_BASELINE_REF=a703383 \
  bun bench/runtime-compare.ts <owned-baseline>/dist/kit/handler.js <new-http-result.json> 1000
```

The runners reject existing output files and save samples incrementally. HTTP cache directories are now unique per run/pair rather than overwriting historical cache state. Public component API, encoding, quality and processing revision are unchanged by this handler-only task. No new native build surface. Component size and local build/RSS leadership remain open.
