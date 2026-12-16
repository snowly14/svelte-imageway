# ADR 44: Explicit active Svelte sources and balanced synthetic measurements

Date: 2026-12-16. Status: accepted.

The global tsconfig included TypeScript patterns but no explicit Svelte sources. Include library components and the active plain-Svelte component example in its diagnostics. Preserve the deferred documentation website outside this scope. A temporary erroneous component produced exit 1; removing it restored zero diagnostics. Existing CI runs this same check.

The small synthetic comparison used a fixed tool order and passed `q` to imagetools rather than its `quality` directive. Use all six permutations and the correct per-tool spelling. Keep sequential cold/warm child processes, record process wall time separately from the internal build timer, report median and interpolated quartiles, and allow a separate results directory through IMAGEWAY_BENCH_RESULTS. Reject spawn failures. Preserve historical results: these fixes do not retroactively make old comparisons fair.

This remains a synthetic workload with different tool artifacts, no perceptual equivalence guarantee, and no claim about photographic performance or library speed improvements. The existing startup-inclusive photographic harness remains preferable for equal-output experiments. No public API or encoding implementation changes.
