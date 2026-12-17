import type { HTMLImgAttributes } from 'svelte/elements';
import type {
  ImageArtifact,
  ImageProvider,
  ImageSource,
  Fit,
  Position,
  OutputFormat,
} from './core/types.js';
import { invariant } from './core/errors.js';
import { resolveImageArtifact } from './core/artifact.js';

/** Public browser configuration; intentionally contains no private server fields. */
export interface ImageContextConfig {
  /** Auto uses server negotiation where supported; picture forces explicit sources. */
  formatStrategy?: 'auto' | 'picture' | 'img';
  provider?: ImageProvider;
  providers?: Readonly<Record<string, ImageProvider>>;
  widths?: readonly number[];
  quality?: number;
  formats?: readonly OutputFormat[];
}
/** Headless input shared by components and custom image presentation. */
export interface ImageOptions extends Omit<
  HTMLImgAttributes,
  'src' | 'alt' | 'width' | 'height' | 'class' | 'style' | 'placeholder'
> {
  src: ImageArtifact | string;
  alt: string;
  width?: number;
  height?: number;
  priority?: boolean;
  fit?: Fit;
  position?: Position;
  placeholder?: string | false;
  quality?: number;
  /** Serve the supplied original URL without optimization or generated previews. */
  unoptimized?: boolean;
  provider?: ImageProvider;
  config?: ImageContextConfig;
  formatStrategy?: 'auto' | 'picture' | 'img';
  class?: string;
  style?: string;
  transitionName?: string;
  contentVisibility?: 'auto' | 'visible';
}
/** Expand shorthand such as "sm:100vw md:50vw lg:33vw" into valid HTML sizes. */
export function imageSizes(sizes = '100vw', lazy = true): string {
  if (sizes.startsWith('auto') && !lazy) return sizes.replace(/^auto\s*,?\s*/, '') || '100vw';
  if (!/\b(?:sm|md|lg|xl):/.test(sizes)) return sizes;
  let result = '100vw';
  for (const token of sizes.trim().split(/\s+/)) {
    const [name, value] = token.split(':');
    const min =
      name === 'sm'
        ? 640
        : name === 'md'
          ? 768
          : name === 'lg'
            ? 1024
            : name === 'xl'
              ? 1280
              : undefined;
    result = (value && min ? `(min-width: ${min}px) ${value}` : token) + ', ' + result;
  }
  return result;
}
/** Compute native attributes without touching browser globals. */
export function getImageProps(
  options: ImageOptions,
): HTMLImgAttributes & { sources: ImageSource[]; placeholder?: string } {
  invariant(
    typeof options.alt === 'string',
    'ALT',
    'Image alt is required; use alt="" for decorative images.',
  );
  const {
    src,
    priority,
    provider: explicit,
    config = {},
    fit = 'inside',
    position = 'center',
    quality: explicitQuality,
    unoptimized,
    formatStrategy,
    placeholder,
    transitionName,
    contentVisibility,
    ...native
  } = options;
  const strategy = formatStrategy ?? config.formatStrategy ?? 'auto';
  const nativeOnly = strategy === 'img';
  let artifact = resolveImageArtifact(src);
  const quality = unoptimized
    ? undefined
    : (explicitQuality ?? (artifact?.qualities ? config.quality : undefined));
  if (!unoptimized && quality !== undefined) {
    invariant(
      Number.isInteger(quality) && quality >= 1 && quality <= 100,
      'QUALITY',
      'quality must be an integer from 1 to 100.',
    );
    if (artifact?.qualities) {
      // Generated quality keys are integer indices (1–100), enumerated ascending.
      const variants = Object.entries(artifact.qualities);
      const selected =
        variants.find(([q]) => +q >= quality)?.[1] ??
        (explicitQuality === undefined ? variants.at(-1)?.[1] : undefined);
      invariant(selected, 'QUALITY', 'Quality not built; configure imageway qualities.');
      artifact = selected;
    } else if (artifact)
      invariant(
        artifact.quality === quality,
        'QUALITY',
        'Local quality must be built: use the Vite plugin or q import directive.',
      );
  }
  const representation = unoptimized
    ? artifact?.original && { ...artifact.original, srcset: undefined }
    : nativeOnly
      ? (artifact?.img ?? artifact)
      : artifact;
  if (unoptimized && artifact && typeof src !== 'string')
    invariant(
      artifact.original,
      'ORIGINAL',
      'Unoptimized artifacts need original metadata; use normal imports or ?url.',
    );
  const original = representation?.src ?? (src as string);
  const provider = !unoptimized && !artifact && (explicit ?? selectProvider(original, config));
  let fallback = original;
  let srcset = unoptimized ? native.srcset : representation?.srcset;
  let sources = unoptimized || nativeOnly ? [] : (artifact?.sources ?? []);
  const width = native.width ?? representation?.width,
    height = native.height ?? representation?.height;
  if (!unoptimized && quality !== undefined)
    invariant(
      !original.startsWith('data:'),
      'QUALITY',
      'Inline images cannot change quality; use a Vite import or provider source.',
    );
  if (provider && !original.startsWith('data:')) {
    provider.validate();
    const widths = [
      ...new Set([
        ...(config.widths ?? [320, 640, 960, 1280, 1920]).filter((v) => !width || v < width),
        width ?? 1920,
      ]),
    ].sort((a, b) => a - b);
    const source = !/^[a-z]+:/i.test(original)
      ? { key: original.replace(/^\//, '') }
      : { url: original };
    if (provider.capabilities.fixed) {
      invariant(quality === undefined, 'QUALITY', 'This provider has fixed quality.');
      fallback = provider.buildUrl(source);
      srcset = undefined;
      sources = [];
    } else {
      const request = { ...source, fit, position, q: quality ?? config.quality ?? 75 };
      const formats =
        provider.capabilities.explicitFormat === false ||
        (strategy !== 'picture' && provider.capabilities.autoFormat === true && !config.formats)
          ? []
          : provider.capabilities.formats.filter(
              (v) =>
                ['avif', 'webp', 'jpeg', 'png'].includes(v) &&
                (!config.formats || config.formats.includes(v)) &&
                (!provider.capabilities.maxWidthByFormat?.[v] ||
                  widths.at(-1)! <= provider.capabilities.maxWidthByFormat[v]!),
            );
      const fallbackWidth = width ?? 1920;
      const fallbackFormat =
        (nativeOnly && formats.includes('webp')
          ? 'webp'
          : formats.includes('jpeg')
            ? 'jpeg'
            : formats.at(-1)) ?? 'auto';
      const buildUrl = (w: number, format: OutputFormat | 'auto') =>
        provider.buildUrl({ ...request, w, format });
      fallback = buildUrl(fallbackWidth, fallbackFormat);
      const srcsetFor = (format: OutputFormat | 'auto') =>
        widths
          .map(
            (w) =>
              `${w === fallbackWidth && format === fallbackFormat ? fallback : buildUrl(w, format)} ${w}w`,
          )
          .join(', ');
      srcset = srcsetFor(fallbackFormat);
      sources = (nativeOnly ? [] : formats)
        .filter((v) => v !== fallbackFormat)
        .map((format) => ({ type: `image/${format}`, srcset: srcsetFor(format) }));
    }
  }
  const lazy = !priority && options.loading !== 'eager';
  if (!unoptimized && quality !== undefined && !artifact && !provider)
    invariant(false, 'QUALITY', 'quality needs an image provider or a processed Vite import.');
  const disabled = unoptimized || placeholder === false || placeholder === 'none';
  const preview =
    disabled || placeholder === 'color'
      ? undefined
      : placeholder &&
          placeholder !== 'lqip' &&
          placeholder !== 'thumbhash' &&
          placeholder !== 'blurhash'
        ? placeholder
        : artifact?.placeholder;
  const safePreview =
    preview && /^data:image\/(?:webp|png|jpeg);base64,[a-zA-Z0-9+/]+=*$/.test(preview)
      ? preview
      : undefined;
  const dominantColor = !disabled && artifact?.dominantColor;
  const color =
    dominantColor && /^#[a-f\d]{6,8}$/i.test(dominantColor) ? dominantColor : 'transparent';
  const cssFit = fit === 'inside' ? 'contain' : fit === 'outside' ? 'cover' : fit;
  const cssPosition =
    position === 'entropy' || position === 'attention' ? 'center' : position.replace('-', ' ');
  const style =
    `max-width:100%;height:auto;object-fit:${cssFit};object-position:${cssPosition}` +
    (width && height ? `;aspect-ratio:${width}/${height}` : '') +
    `;background-color:${color}` +
    (safePreview ? `;background-image:url("${safePreview}");background-size:cover` : '') +
    (transitionName && /^[a-zA-Z_][\w-]*$/.test(transitionName)
      ? `;view-transition-name:${transitionName}`
      : '') +
    (contentVisibility ? `;content-visibility:${contentVisibility}` : '') +
    (native.style ? `;${native.style}` : '');
  return {
    ...native,
    src: fallback,
    srcset,
    sources,
    width,
    height,
    sizes: srcset ? imageSizes(options.sizes ?? undefined, lazy) : undefined,
    loading: priority ? 'eager' : (options.loading ?? 'lazy'),
    decoding: priority ? 'sync' : (options.decoding ?? 'async'),
    fetchpriority: priority ? 'high' : (options.fetchpriority ?? 'auto'),
    style,
    placeholder: safePreview,
  };
}
function selectProvider(src: string, config: ImageContextConfig): ImageProvider | undefined {
  const providers = config.providers;
  if (!providers) return config.provider;
  let hostname: string | undefined;
  try {
    hostname = new URL(src).hostname;
  } catch {
    /* Local keys use the wildcard provider. */
  }
  return (
    (hostname && Object.hasOwn(providers, hostname) ? providers[hostname] : undefined) ??
    providers['*'] ??
    config.provider
  );
}
