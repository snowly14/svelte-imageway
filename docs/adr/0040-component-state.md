# ADR 40: Share internal component lifecycle state

Status: accepted on the development branch. Date: 2 November 2026.

Image/Picture previously allocated independent reactive values for ready, reveal-animation and failure. Store those independent flags in one reactive integer instead: bits 1/2/4. The source-change effect resets all flags and derives ready from the actual image's completion/dimensions. A load sets ready, clears failure and preserves the existing resource-timing rule for a first transferred load's reveal. An error sets failure without discarding ready/reveal. Cached loads still short-circuit resource timing and call the user's native callback with the image as receiver.

This preserves every public prop, snippet, provider, placeholder, style, preload, alt and SSR/no-JS behavior. No state is exposed publicly and no migration is required. The existing reduced-motion stylesheet is unchanged. A real browser regression now explicitly verifies error-after-success and cached recovery in addition to initial failure and source changes.

The same-workspace isolated complete entries shrink only **2951→2945 /3097→3095 JS gzip bytes** for Image/Picture, with unchanged **206 CSS bytes each**. Archive-path controls differ and are recorded separately. Seven-pair complete client pages and exact SSR HTML, six strict hydration/no-JS fixtures and Chromium/WebKit lifecycle tests all validate the selected code. Picture's SSR median regresses slightly; no broad rendering speedup or under-2000-byte claim is made. [Protocol and every cost](../../bench/COMPONENT-STATE-2026-11-02.md).

Use a small fixed representation in Svelte; Rust/WASM would add browser code and initialization without useful CPU work here. Existing server-side native processing, cache identities and contributor steps are unchanged.
