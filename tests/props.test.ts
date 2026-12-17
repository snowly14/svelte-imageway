import { describe, expect, expectTypeOf, it } from 'vitest';
import {
  getImageProps,
  imageSizes,
  type ImageOptions,
} from '../packages/svelte-imageway/src/lib/props.js';
import { backgroundStyle, cssUrl } from '../packages/svelte-imageway/src/lib/background.js';
import type {
  ImageArtifact,
  ImageProvider,
} from '../packages/svelte-imageway/src/lib/core/types.js';
import type {
  ImageProps,
  PictureProps,
} from '../packages/svelte-imageway/src/lib/component-types.js';
import { local } from '../packages/svelte-imageway/src/lib/providers/local.js';
import {
  registerImageArtifact,
  resolveImageArtifact,
} from '../packages/svelte-imageway/src/lib/core/artifact.js';
const artifact: ImageArtifact = {
  src: '/fallback.png',
  srcset: '/small.png 320w, /large.png 640w',
  sources: [{ type: 'image/avif', srcset: '/small.avif 320w, /large.avif 640w' }],
  width: 640,
  height: 400,
  aspectRatio: 1.6,
  dominantColor: '#ff0000',
  placeholder: 'data:image/webp;base64,YWJj',
};
describe('headless and type contract', () => {
  it('resolves normal URL imports and replaces HMR identities without losing shared originals', () => {
    registerImageArtifact('/registered-original.jpg', artifact, 'module-a');
    registerImageArtifact('/registered-original.jpg', artifact, 'module-b');
    expect(getImageProps({ src: '/registered-original.jpg', alt: '' })).toMatchObject({
      src: artifact.src,
      width: 640,
      height: 400,
    });
    registerImageArtifact('/updated-original.jpg', artifact, 'module-a');
    expect(resolveImageArtifact('/registered-original.jpg')).toBe(artifact);
    registerImageArtifact('/updated-original.jpg', artifact, 'module-b');
    expect(resolveImageArtifact('/registered-original.jpg')).toBeUndefined();
    expect(resolveImageArtifact('/updated-original.jpg')).toBe(artifact);
  });
  it('keeps img presentation separate and rejects picture-only component props', () => {
    const img = {
      ...artifact,
      img: {
        src: '/large.webp',
        srcset: '/small.webp 320w, /large.webp 640w',
        width: 640,
        height: 400,
        type: 'image/webp',
      },
    };
    const native = getImageProps({ src: img, alt: '', formatStrategy: 'img' });
    expect(native.src).toBe('/large.webp');
    expect(native.srcset).toContain('/small.webp');
    expect(native.sources).toEqual([]);
    expect(getImageProps({ src: artifact, alt: '', formatStrategy: 'img' }).src).toBe(artifact.src);
    const picture: PictureProps = { src: artifact, alt: '', sources: artifact.sources };
    expect(picture.sources).toBe(artifact.sources);
    // @ts-expect-error Image never renders picture sources.
    const invalid: ImageProps = { src: artifact, alt: '', sources: artifact.sources };
    // @ts-expect-error Use Picture, rather than changing Image markup through a strategy.
    const strategy: ImageProps = { src: artifact, alt: '', formatStrategy: 'picture' };
    void invalid;
    void strategy;
  });
  it('does not inspect providers for already optimized artifacts', () => {
    const config = {
      get providers(): never {
        throw Error('Unnecessary provider lookup');
      },
    };
    expect(getImageProps({ src: artifact, alt: '', config }).src).toBe(artifact.src);
    registerImageArtifact('/already-built.jpg', artifact, 'provider-fast-path');
    expect(getImageProps({ src: '/already-built.jpg', alt: '', config }).srcset).toBe(
      artifact.srcset,
    );
  });
  it('keeps Image props typed for local imports, dynamic URLs and native events', () => {
    const props: ImageProps = {
      src: artifact,
      alt: '',
      priority: true,
      onload(event) {
        expectTypeOf(event).toExtend<Event>();
        expectTypeOf(event).not.toBeAny();
      },
    };
    expectTypeOf(props.src).toEqualTypeOf<ImageArtifact | string>();
    const dynamic: ImageProps = { src: '/photo.jpg', alt: '' };
    // @ts-expect-error An explicit alt is required for accessibility.
    const missingAlt: ImageProps = { src: artifact };
    const provider: ImageProps = { src: artifact, alt: '', provider: local() };
    void dynamic;
    void missingAlt;
    void provider;
  });
  it('negotiates dynamic local formats automatically, with an explicit picture override', () => {
    const options = { src: '/photo.jpg', alt: 'Photo', provider: local(), width: 800 };
    const automatic = getImageProps(options);
    expect(automatic.sources).toEqual([]);
    expect(automatic.src).not.toMatch(/[?&]f=/);
    expect(automatic.srcset).toContain('800w');
    expect(automatic).not.toHaveProperty('formatStrategy');
    const picture = getImageProps({ ...options, formatStrategy: 'picture' });
    expect(picture.sources.map((source) => source.type)).toContain('image/webp');
    const restricted = getImageProps({ ...options, config: { formats: ['webp'] } });
    expect(restricted.src).toMatch(/webp/);
    const imported = getImageProps({ ...options, src: artifact });
    expect(imported.sources).toEqual(artifact.sources);
    // @ts-expect-error Only supported strategies are accepted.
    const invalid: ImageOptions = { ...options, formatStrategy: 'magic' };
    void invalid;
  });
  it('preserves native callbacks and data attributes without mutating frozen options', () => {
    const onload = () => undefined,
      onerror = () => undefined;
    const options = Object.freeze({
      src: artifact,
      alt: 'Photo',
      formatStrategy: 'img' as const,
      onload,
      onerror,
      'data-photo': 'hero',
    });
    const attributes = getImageProps(options);
    expect(attributes).toMatchObject({ onload, onerror, 'data-photo': 'hero' });
    expect(attributes.sources).toEqual([]);
    attributes.alt = 'Changed';
    expect(options.alt).toBe('Photo');
  });
  it('expands only supported size tokens and keeps reverse-priority media order', () => {
    expect(imageSizes('constructor:20vw sm:100vw toString:25vw md:50vw __proto__:30vw')).toBe(
      '__proto__:30vw, (min-width: 768px) 50vw, toString:25vw, (min-width: 640px) 100vw, constructor:20vw, 100vw',
    );
    expect(imageSizes('sm: md:50vw:ignored xl:25vw')).toBe(
      '(min-width: 1280px) 25vw, (min-width: 768px) 50vw, sm:, 100vw',
    );
    expect(imageSizes('auto, 50vw', false)).toBe('50vw');
  });
  it('preserves shorthand parsing across inherited names, empty values and mixed tokens', () => {
    const reference = (sizes: string, lazy: boolean): string => {
      if (sizes.startsWith('auto') && !lazy) return sizes.replace(/^auto\s*,?\s*/, '') || '100vw';
      if (!/\b(?:sm|md|lg|xl):/.test(sizes)) return sizes;
      const breakpoints: Record<string, number> = Object.assign(Object.create(null), {
        sm: 640,
        md: 768,
        lg: 1024,
        xl: 1280,
      });
      let result = '100vw';
      for (const token of sizes.trim().split(/\s+/)) {
        const [name, value] = token.split(':');
        const min = breakpoints[name!];
        result = (value && min ? `(min-width: ${min}px) ${value}` : token) + ', ' + result;
      }
      return result;
    };
    const tokens = [
      'sm:100vw',
      'md:50vw:extra',
      'lg:',
      'xl:25vw',
      'constructor:1vw',
      '__proto__:10vw',
      'toString:9vw',
      'foo:5vw',
      ':bar',
      'plain',
      'auto,',
    ];
    let state = 51;
    for (let i = 0; i < 1024; i++) {
      const selected = [];
      for (let j = 0; j < 4; j++) {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
        selected.push(tokens[state % tokens.length]);
      }
      const sizes = selected.join(i % 2 ? ' ' : '\t');
      expect(imageSizes(sizes, !!(i % 3))).toBe(reference(sizes, !!(i % 3)));
    }
  });
  it.each([
    [undefined, 'data:image/webp;base64,YWJj', '#ff0000'],
    [false, undefined, 'transparent'],
    ['none', undefined, 'transparent'],
    ['color', undefined, '#ff0000'],
    ['lqip', 'data:image/webp;base64,YWJj', '#ff0000'],
    ['thumbhash', 'data:image/webp;base64,YWJj', '#ff0000'],
    ['blurhash', 'data:image/webp;base64,YWJj', '#ff0000'],
    ['data:image/png;base64,YQ==', 'data:image/png;base64,YQ==', '#ff0000'],
    ['unsafe', undefined, '#ff0000'],
  ] as const)('preserves preview selection for %s', (placeholder, expectedPreview, color) => {
    const attrs = getImageProps({ src: artifact, alt: '', placeholder });
    expect(attrs.placeholder).toBe(expectedPreview);
    expect(attrs.style).toContain(`background-color:${color}`);
    expect(attrs.style?.includes('background-image:')).toBe(expectedPreview !== undefined);
  });
  it('classifies provider sources consistently for slash-prefixed, relative and scheme URLs', () => {
    const requests: Array<{ key?: string; url?: string }> = [];
    const provider: ImageProvider = {
      name: 'source-contract',
      capabilities: {
        formats: ['webp'],
        fit: ['inside'],
        animation: false,
        signature: false,
        smartCrop: false,
        fixed: true,
      },
      validate() {},
      buildUrl(request) {
        requests.push(request);
        return '/output.webp';
      },
    };
    for (const [src, expected] of [
      ['/photo.jpg', { key: 'photo.jpg' }],
      ['//host/photo.jpg', { key: '/host/photo.jpg' }],
      ['folder/photo.jpg', { key: 'folder/photo.jpg' }],
      ['file-name:x', { key: 'file-name:x' }],
      ['https://host/photo.jpg', { url: 'https://host/photo.jpg' }],
      ['MAILTO:person', { url: 'MAILTO:person' }],
    ] as const) {
      getImageProps({ src, alt: '', provider });
      expect(requests.at(-1)).toEqual(expected);
    }
    const before = requests.length;
    getImageProps({ src: 'data:image/png;base64,YQ==', alt: '', provider });
    expect(requests).toHaveLength(before);
  });
  it('reuses the fallback candidate URL without rebuilding or mutating provider requests', () => {
    const calls: Array<{ w?: number; format?: string }> = [];
    const provider: ImageProvider = {
      name: 'counted',
      capabilities: {
        formats: ['jpeg', 'webp'],
        fit: ['inside'],
        animation: false,
        signature: false,
        smartCrop: false,
      },
      validate() {},
      buildUrl(request) {
        calls.push({ ...request });
        return `/photo?w=${request.w}&format=${request.format}&token=${calls.length}`;
      },
    };
    const options = {
      src: 'https://images.example/photo.jpg',
      alt: '',
      width: 640,
      provider,
      config: { widths: [320, 320, 960] },
      formatStrategy: 'img' as const,
    };
    const image = getImageProps(options);
    expect(calls).toHaveLength(2);
    expect(calls.map((c) => c.w)).toEqual([640, 320]);
    expect(image.srcset).toContain(`${image.src} 640w`);
    expect(image.srcset).toContain('320w');
    expect(options.config.widths).toEqual([320, 320, 960]);
    calls.length = 0;
    const picture = getImageProps({ ...options, formatStrategy: 'picture' });
    expect(calls).toHaveLength(4);
    expect(picture.srcset).toContain(`${picture.src} 640w`);
    expect(picture.sources[0]?.type).toBe('image/webp');
    expect(picture.sources[0]?.srcset).toContain('640w');
    expect(calls[0]?.format).toBe('jpeg');
    expect(calls.filter((c) => c.format === 'jpeg' && c.w === 640)).toHaveLength(1);
  });
  it('uses a single checked dominant-colour value and preserves exact style ordering', () => {
    let reads = 0;
    const src = {
      ...artifact,
      get dominantColor() {
        return ++reads < 3 ? '#123456' : 'red;display:none';
      },
    };
    const image = getImageProps({
      src,
      alt: '',
      fit: 'outside',
      position: 'top-left',
      style: 'border:0',
      transitionName: 'hero',
      contentVisibility: 'auto',
    });
    expect(reads).toBe(1);
    expect(image.style).toBe(
      'max-width:100%;height:auto;object-fit:cover;object-position:top left;aspect-ratio:640/400;background-color:#123456;background-image:url("data:image/webp;base64,YWJj");background-size:cover;view-transition-name:hero;content-visibility:auto;border:0',
    );
    expect(image.style).not.toContain('display:none');
  });
  it('requires alt including explicit decorative alt, and derives dimensions safely', () => {
    // @ts-expect-error alt is mandatory even for a raw URL.
    const invalid: ImageOptions = { src: '/photo.png' };
    void invalid;
    // @ts-expect-error Component props also enforce alt.
    const invalidComponent: ImageProps = { src: artifact };
    void invalidComponent;
    expectTypeOf<ImageProps['alt']>().toEqualTypeOf<string>();
    expect(() => getImageProps({ src: artifact } as ImageOptions)).toThrow(/alt/);
    const image = getImageProps({ src: artifact, alt: '', priority: true, sizes: 'auto, 50vw' });
    expect(image).toMatchObject({
      width: 640,
      height: 400,
      loading: 'eager',
      fetchpriority: 'high',
      decoding: 'sync',
      sizes: '50vw',
    });
    expect(image.style).toContain('aspect-ratio:640/400');
    expect(image.sources).toEqual(artifact.sources);
    const hostile = getImageProps({
      src: {
        ...artifact,
        placeholder: 'url("javascript:evil")',
        dominantColor: 'red;display:none',
      },
      alt: 'safe',
    });
    expect(hostile.style).not.toContain('javascript');
    expect(hostile.style).not.toContain('display:none');
    expect(
      getImageProps({ src: artifact, alt: '', placeholder: false }).placeholder,
    ).toBeUndefined();
    expect(imageSizes('sm:100vw md:50vw')).toBe(
      '(min-width: 768px) 50vw, (min-width: 640px) 100vw, 100vw',
    );
  });
  it('selects providers by domain without fetching or requiring window', () => {
    const provider: ImageProvider = {
      name: 'test',
      capabilities: {
        formats: ['avif', 'webp', 'jpeg'],
        fit: ['inside'],
        animation: false,
        signature: false,
        smartCrop: false,
      },
      validate() {},
      buildUrl: (r) => `/proxy?w=${r.w}&format=${r.format}`,
    };
    const remote = getImageProps({
      src: 'https://images.example/a.jpg',
      alt: 'Example',
      width: 640,
      height: 400,
      config: { providers: { 'images.example': provider } },
    });
    expect(remote.src).toBe('/proxy?w=640&format=jpeg');
    expect(remote.sources[0]?.type).toBe('image/avif');
    expect(remote.srcset).toContain('320w');
    expect(
      getImageProps({ src: 'https://constructor/image.jpg', alt: '', config: { providers: {} } })
        .src,
    ).toBe('https://constructor/image.jpg');
    expect(getImageProps({ src: '/original.png', alt: '' }).src).toBe('/original.png');
  });
  it('escapes background raw-text URLs and generates typed image-set with a fallback', () => {
    expect(cssUrl('</style>"')).not.toContain('</style>');
    const css = backgroundStyle(artifact);
    expect(css).toContain('background-image:url("/fallback.png")');
    expect(css).toContain('image-set(');
    expect(css).toContain('type("image/avif")');
  });
});

it.each([1, 320, 640, 641, 1920])(
  'prunes provider formats by the highest selected width (%i)',
  (width) => {
    const calls: Array<{ w?: number; format?: string }> = [];
    const provider: ImageProvider = {
      name: 'bounded-format',
      capabilities: {
        formats: ['avif', 'webp', 'jpeg'],
        fit: ['inside'],
        animation: false,
        signature: false,
        smartCrop: false,
        maxWidthByFormat: { avif: 640 },
      },
      validate() {},
      buildUrl(request) {
        calls.push(request);
        return `/image?w=${request.w}&format=${request.format}`;
      },
    };
    const widths = [960, 320, 320, 640, 1];
    const image = getImageProps({
      src: '/photo.jpg',
      alt: '',
      width,
      provider,
      formatStrategy: 'picture',
      config: { widths },
    });
    expect(image.sources.some((source) => source.type === 'image/avif')).toBe(width <= 640);
    expect(calls.filter((call) => call.format === 'avif').every((call) => call.w! <= 640)).toBe(
      true,
    );
    expect(widths).toEqual([960, 320, 320, 640, 1]);
  },
);

it('selects prebuilt quality variants and rejects unsupported silent overrides', () => {
  const low = { ...artifact, src: '/low.webp', quality: 30, img: undefined };
  const high = { ...artifact, src: '/high.webp', quality: 90, img: undefined };
  const src = {
    ...high,
    qualities: { 30: low, 90: high },
    original: { src: '/original.png', width: 800, height: 600 },
  };
  expect(getImageProps({ src, alt: '', quality: 30 }).src).toBe('/low.webp');
  expect(getImageProps({ src, alt: '', config: { quality: 30 } }).src).toBe('/low.webp');
  expect(getImageProps({ src, alt: '', quality: 70 }).src).toBe('/high.webp');
  expect(() => getImageProps({ src, alt: '', quality: 100 })).toThrow(/not built/);
  expect(() => getImageProps({ src: artifact, alt: '', quality: 30 })).toThrow(/must be built/);
  expect(() => getImageProps({ src: '/image.png', alt: '', quality: 80 })).toThrow(/provider/);
});

it('bypasses providers, generated sources and previews when unoptimized', () => {
  const provider = {
    validate: () => {
      throw Error('provider called');
    },
  } as never;
  const src = { ...artifact, original: { src: '/original.png', width: 800, height: 600 } };
  const props = getImageProps({
    src,
    alt: '',
    unoptimized: true,
    provider,
    quality: 10,
    priority: true,
  });
  expect(props.src).toBe('/original.png');
  expect(props.width).toBe(800);
  expect(props.srcset).toBeUndefined();
  expect(props.sources).toEqual([]);
  expect(props.placeholder).toBeUndefined();
  expect(props.style).not.toContain('background-image');
  expect(props).not.toHaveProperty('unoptimized');
  expect(props).not.toHaveProperty('quality');
  expect(
    getImageProps({ src: 'https://example.com/raw.jpg', alt: '', unoptimized: true, provider }).src,
  ).toBe('https://example.com/raw.jpg');
});

it('uses a declared local quality default even when the global default is above its ladder', () => {
  const low = { ...artifact, quality: 20, src: '/low.webp', img: undefined };
  const src = { ...low, qualities: { 20: low } };
  expect(getImageProps({ src, alt: '', config: { quality: 75 } }).src).toBe('/low.webp');
  expect(() => getImageProps({ src, alt: '', quality: 75 })).toThrow(/Quality not built/);
});
