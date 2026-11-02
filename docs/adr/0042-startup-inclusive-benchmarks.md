# ADR 42: Include Sharp loading in build timers

Status: accepted. Date: 2 November 2026.

The shared photographic utility imported Sharp statically, including when fresh build children only needed its hash helper. Their timer excluded main-thread Sharp startup. The improvements child also imported it eagerly for a separate histogram mode. This setup obscures sequential parent/worker startup and must be corrected before evaluating scheduling changes.

Make shared corpus preparation/environment collection and the selected histogram mode import Sharp explicitly. Lightweight helpers stay backend-free. Fresh build children assert/record that Sharp is not already loaded. An explicit preload flag provides an honestly labelled control; preserve every historical row and distinguish full-process wall times from the inner build timer. Add a fresh-realm regression for this boundary.

Seven identical-code preload/startup-inclusive studies profile logical concurrency 1/2/4, cold/warm latency and RSS. A separate equal-output tool comparison includes an identical-code A/A baseline/candidate. Both competitors still lead. Frozen-copy instrumentation records Worker construction/online, actual lazy Sharp awaits, main/worker metadata and encoding awaits. It never imports Sharp ahead of the production lazy call, writes separate per-thread files and validates output bytes. Synchronous tracing affects timing/RSS: its events are diagnostics, not benchmark samples or native CPU attribution.

The traces identify an opportunity to overlap worker startup with parent backend loading. Any later hint may affect scheduling only, never trusted metadata/limits/cache validity, and must preserve worker-free warm builds and termination barriers. No production behavior, cache revision, native artifact or public API changes in this task. [Every sample and methodology correction](../../bench/STARTUP-HELPER-2026-11-02.md).
