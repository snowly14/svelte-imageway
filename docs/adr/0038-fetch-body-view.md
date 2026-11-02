# ADR 38: Let Fetch snapshot an exact-range image view

Status: accepted on the development branch. Date: 2 November 2026.

The framework-neutral Node/Bun image service previously constructed `new Uint8Array(result.data)` before passing it to `Response`. The processor already returns an owned output, and Fetch snapshots ordinary ArrayBuffer views. The extra application-level copy is unnecessary.

Create a view using the payload's backing ArrayBuffer, byte offset and byte length. This must not expose unrelated bytes in a pooled Buffer. Shared memory keeps the defensive copy: it is not an ordinary ArrayBuffer accepted by the Fetch body type, and its contents could change externally. Cross-realm ordinary backing stores conservatively take that same copying fallback. Response owns its snapshot; no reference to a mutable cache payload or source buffer is exposed. HEAD/304 paths do not construct a view or body.

Post-construction mutation and exact-range gates execute on Node 22.23.3, 24.22.0, 26.11.1 and Bun 1.4.3, including empty, 1-byte, large, nonzero-offset and shared-memory cases. Unit tests also exercise pooled Buffers. Concurrent real service responses validate bytes, content lengths, ETags and a subsequent cache hit after earlier consumed outputs are mutated.

Seven alternating process pairs measure complete Response construction plus consumption, including the platform snapshot. Node 1 MiB bodies improve 190.984→156.228 µs; Bun 90.509→40.917 µs. Node 16 KiB peak RSS regresses 141.69→158.98 MiB even though explicit copying decreases. All costs and samples remain visible. A separate seven-pair actual HTTP comparison against the already-correct ownership baseline measures only a small local difference (13275→13522 requests/s), not faster codecs or a general throughput guarantee. [Protocol and all results](../../bench/RESPONSE-BODY-2026-11-02.md).

No public API, encoded bytes, quality, processing key, source TTL, admission bound or worker deadline changes. No Rust crossing is added for a copy that can be removed altogether. No contributor build step changes.
