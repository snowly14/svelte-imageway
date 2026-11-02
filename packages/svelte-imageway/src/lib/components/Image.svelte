<script lang="ts">
  import '../image.css';
  import { getImageProps } from '../props.js';
  import { getImageConfig } from '../context.js';
  import type { ImageProps as Props } from '../component-types.js';
  import { invariant } from '../core/errors.js';
  let {
    sources,
    source,
    formatStrategy,
    loading,
    error,
    loadingContent,
    errorContent,
    ...props
  }: Props = $props();
  const config = getImageConfig();
  const attributes = $derived.by(() => {
    invariant(
      sources === undefined && source === undefined && formatStrategy === undefined,
      'PICTURE_REQUIRED',
      'Use Picture for sources, source, or formatStrategy.',
    );
    const {
      sources: unusedSources,
      placeholder,
      ...native
    } = getImageProps({
      ...props,
      config,
      formatStrategy: 'img',
      loading: typeof loading === 'string' ? loading : undefined,
    });
    void unusedSources;
    void placeholder;
    return native;
  });
  let element: HTMLImageElement;
  // Ready, reveal animation and failure are independent bits.
  let status = $state(0);
  $effect(() => {
    void attributes.src;
    void attributes.srcset;
    status = element?.complete && element.naturalWidth > 0 ? 1 : 0;
  });
</script>

<svelte:head>
  {#if props.priority}
    <link
      rel="preload"
      as="image"
      {...{ href: attributes.src, imagesrcset: attributes.srcset, imagesizes: attributes.sizes }}
      fetchpriority="high"
    />
  {/if}
</svelte:head>
<img
  {...attributes}
  bind:this={element}
  class:imageway-image={true}
  class:ready={status & 1}
  class:fade={status & 2}
  onload={(event) => {
    status =
      1 |
      (!(status & 1) &&
      ((
        performance.getEntriesByName(element.currentSrc).at(-1) as
          PerformanceResourceTiming | undefined
      )?.transferSize ?? 0) > 300
        ? 2
        : 0);
    props.onload?.call(element, event);
  }}
  onerror={(event) => {
    status |= 4;
    props.onerror?.call(element, event);
  }}
/>
{@render (status & 4
  ? (errorContent ?? error)
  : !(status & 1)
    ? (loadingContent ?? (typeof loading === 'function' ? loading : undefined))
    : undefined)?.()}
