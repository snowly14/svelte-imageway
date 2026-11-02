# ADR 37: Own each coalesced processor result

Status: accepted on the development branch. Date: 2 November 2026.

`ImageProcessor` coalesces same-key work using `SingleFlight`. Previously all concurrent observers received the same mutable `ProcessedImage` object and `Buffer`. Its cache retained a separate private copy, but one caller could mutate another caller's result. This occurs on cold, memory and disk paths, independently of whether the source is prepared.

Keep one job and the existing queue, decoder, input, output and cache bounds. The caller whose callback starts that job owns the original result. Other observers synchronously copy its flat metadata and payload after awaiting the shared job. A single caller retains the previous payload-copy count. Cache storage still takes its own defensive copy, including when a custom transform pool supplies an output.

`SingleFlight` removes its pending entry in `finally` before fulfilling the shared promise. All already-subscribed processor continuations run before any caller can observe and mutate the returned result. Those continuations do not await between receiving the result and copying it. Arrivals after removal start a new job and receive the cache's defensive copy. The cold/memory/disk regression mutates the earliest observed result before awaiting the other seven, then mutates each remaining result and verifies the next cache hit's bytes and dimensions.

An initial shared `{value, claimed}` wrapper and extracted async cache method passed correctness checks but added unnecessary objects and promise work. Its source patch and all seven-pair samples are retained alongside the selected local-owner implementation. This change is ownership correctness, not an encoder optimization. The unsafe baseline avoids copies for extra observers; its coalesced throughput is not an equivalent-ownership performance control. Extra output copies can increase peak RSS for large coalesced results. No Rust surface is added: moving buffer ownership and copies through WASM would add crossings without CPU-bound work to accelerate.

See [the measurement protocol and all costs](../../bench/OWNERSHIP-2026-11-02.md). The public API and encoded representations are unchanged. The processing fingerprint initially changes normally; any future cache-equivalence alias requires a separate exact-source review and upgrade proof.
