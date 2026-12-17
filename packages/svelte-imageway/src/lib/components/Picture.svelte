<script lang="ts">
  import '../image.css';
  import { getImageProps } from '../props.js';
  import { getImageConfig } from '../context.js';
  import type { PictureProps as Props } from '../component-types.js';
  let {
    sources: explicitSources,
    source,
    loading,
    error,
    loadingContent,
    errorContent,
    ...props
  }: Props = $props();
  const config = getImageConfig();
  const image = $derived.by(() => {
    return getImageProps({
      ...props,
      config,
      formatStrategy: 'picture',
      loading: typeof loading === 'string' ? loading : undefined,
    });
  });
  const attributes = $derived.by(() => {
    const { sources, placeholder, ...native } = image;
    void sources;
    void placeholder;
    return native;
  });
  const sources = $derived(props.unoptimized ? [] : (explicitSources ?? image.sources));
  const preload = $derived(sources[0]);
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
  {#if props.priority && (!source || props.unoptimized)}
    <link
      rel="preload"
      as="image"
      href={preload ? undefined : attributes.src}
      imagesrcset={preload?.srcset ?? attributes.srcset}
      imagesizes={attributes.sizes}
      type={preload?.type}
      media={preload?.media}
      fetchpriority="high"
    />
  {/if}
</svelte:head>
<picture>
  {#each sources as item, index (index)}
    <source
      srcset={item.srcset}
      type={item.type}
      media={item.media}
      sizes={attributes.sizes}
      width={item.width}
      height={item.height}
    />
  {/each}
  {#if !props.unoptimized}{@render source?.()}{/if}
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
</picture>
{@render (status & 4
  ? (errorContent ?? error)
  : !(status & 1)
    ? (loadingContent ?? (typeof loading === 'function' ? loading : undefined))
    : undefined)?.()}
