import { invariant } from '../../packages/svelte-imageway/dist/core/errors.js';
import { packBlurhash } from '../../packages/svelte-imageway/dist/node/blurhash-encoding.js';

/** Same bounded column reuse and arithmetic order as Rust, without FFI/input copying. */
export function createColumnJS() {
  const tables = new Float64Array(480);
  const output = new Float64Array(36);
  const column = new Float64Array(96);
  for (let i = 0; i < 256; i++) {
    const v = i / 255;
    tables[i] = v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  }
  let previousWidth = 0,
    previousHeight = 0;
  return (data: Uint8Array, width: number, height: number): string => {
    invariant(
      Number.isSafeInteger(width) &&
        Number.isSafeInteger(height) &&
        width > 0 &&
        height > 0 &&
        width <= 32 &&
        height <= 32 &&
        data.length === width * height * 4,
      'PREVIEW_PIXELS',
      'Preview math requires matching RGBA pixels with dimensions between 1 and 32.',
    );
    if (width !== previousWidth || height !== previousHeight) {
      for (let i = 0; i < 4; i++)
        for (let x = 0; x < width; x++)
          tables[256 + i * 32 + x] = Math.cos((Math.PI * i * x) / width);
      for (let j = 0; j < 3; j++)
        for (let y = 0; y < height; y++)
          tables[384 + j * 32 + y] = Math.cos((Math.PI * j * y) / height);
      previousWidth = width;
      previousHeight = height;
    }
    output.fill(0);
    for (let x = 0; x < width; x++) {
      for (let y = 0; y < height; y++) {
        const offset = (y * width + x) * 4;
        for (let c = 0; c < 3; c++) column[y * 3 + c] = tables[data[offset + c]!]!;
      }
      for (let j = 0; j < 3; j++)
        for (let i = 0; i < 4; i++) {
          const offset = (j * 4 + i) * 3;
          const factor = (i === 0 && j === 0 ? 1 : 2) * tables[256 + i * 32 + x]!;
          let r = output[offset]!,
            g = output[offset + 1]!,
            b = output[offset + 2]!;
          for (let y = 0; y < height; y++) {
            const basis = factor * tables[384 + j * 32 + y]!;
            r += basis * column[y * 3]!;
            g += basis * column[y * 3 + 1]!;
            b += basis * column[y * 3 + 2]!;
          }
          output[offset] = r;
          output[offset + 1] = g;
          output[offset + 2] = b;
        }
    }
    const scale = 1 / (width * height);
    for (let c = 0; c < 36; c++) output[c] = output[c]! * scale;
    return packBlurhash(output);
  };
}
