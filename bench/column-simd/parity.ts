import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { createBlurhashEncoder } from '../../packages/svelte-imageway/dist/node/blurhash.js';
import { createColumnJS } from '../controls/blurhash-column-js.ts';

const [baseline, candidate, output] = process.argv.slice(2);
if (!baseline || !candidate || !output)
  throw new Error('Pass baseline WASM, candidate WASM and new output JSON.');
interface Raw {
  memory: WebAssembly.Memory;
  pixels_ptr(): number;
  tables_ptr(): number;
  output_ptr(): number;
  coefficients(w: number, h: number): number;
}
const bytes = await Promise.all([baseline, candidate].map((path) => readFile(path)));
const kernels = await Promise.all(
  bytes.map(async (value) => {
    const module = await WebAssembly.compile(value);
    assert.deepEqual(WebAssembly.Module.imports(module), []);
    const exports = (await WebAssembly.instantiate(module)).exports as unknown as Raw;
    assert.equal(exports.memory.buffer.byteLength, 65536);
    assert.throws(() => exports.memory.grow(1));
    return {
      exports,
      names: WebAssembly.Module.exports(module),
      pointers: Object.fromEntries(
        WebAssembly.Module.exports(module)
          .filter(({ name }) => name.endsWith('_ptr'))
          .map(({ name }) => [name, (exports[name as keyof Raw] as () => number)()]),
      ),
      tables: new Float64Array(exports.memory.buffer, exports.tables_ptr(), 928),
      pixels: new Uint8Array(exports.memory.buffer, exports.pixels_ptr(), 4096),
      coefficients: new Float64Array(exports.memory.buffer, exports.output_ptr(), 36),
    };
  }),
);
assert.deepEqual(kernels[0]!.names, kernels[1]!.names);
for (const k of kernels)
  for (let i = 0; i < 256; i++) {
    const v = i / 255;
    k.tables[i] = v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  }
const encoders = await Promise.all(bytes.map(createBlurhashEncoder));
const js = createColumnJS();
let state = 1,
  cases = 0;
for (let width = 1; width <= 32; width++)
  for (let height = 1; height <= 32; height++) {
    for (const k of kernels) {
      for (let i = 0; i < 4; i++)
        for (let x = 0; x < width; x++)
          k.tables[256 + i * 32 + x] = Math.cos((Math.PI * i * x) / width);
      for (let j = 0; j < 3; j++)
        for (let y = 0; y < height; y++)
          k.tables[384 + j * 32 + y] = Math.cos((Math.PI * j * y) / height);
    }
    for (const kind of ['zero', 'white', 'random']) {
      const input = new Uint8Array(width * height * 4);
      for (let i = 0; i < input.length; i++) {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
        input[i] = kind === 'zero' ? 0 : kind === 'white' ? 255 : state >>> 24;
      }
      for (const k of kernels) {
        k.pixels.set(input);
        assert.equal(k.exports.coefficients(width, height), 1);
      }
      assert.deepEqual(
        new Uint8Array(kernels[0]!.coefficients.buffer, kernels[0]!.coefficients.byteOffset, 288),
        new Uint8Array(kernels[1]!.coefficients.buffer, kernels[1]!.coefficients.byteOffset, 288),
      );
      const expected = encoders[0]!.encode(input, width, height);
      assert.equal(encoders[1]!.encode(input, width, height), expected);
      assert.equal(js(input, width, height), expected);
      cases++;
    }
  }
let invalidCases = 0;
for (const k of kernels) {
  const before = k.coefficients.slice();
  for (const [w, h] of [
    [0, 1],
    [1, 0],
    [33, 32],
    [32, 33],
    [0xffffffff, 1],
    [1, 0xffffffff],
  ]) {
    assert.equal(k.exports.coefficients(w!, h!), 0);
    assert.deepEqual(k.coefficients, before);
    invalidCases++;
  }
}
await writeFile(
  output,
  JSON.stringify(
    {
      protocol:
        'All 1..32 width/height pairs, zero/white/deterministic-random RGBA; all 36 coefficient bit patterns match old/new native, and owned encoded strings match old/new native and bounded column-JS control. Same exports, no imports, fixed 64KiB non-growing memory; invalid ABI dimensions preserve output.',
      cases,
      invalidCases,
      runtime: process.versions.bun ? `Bun ${process.versions.bun}` : process.version,
      artifacts: bytes.map((b, i) => ({
        path: [baseline, candidate][i],
        bytes: b.length,
        sha256: createHash('sha256').update(b).digest('hex'),
        pointers: kernels[i]!.pointers,
      })),
    },
    null,
    2,
  ) + '\n',
  { flag: 'wx' },
);
console.log(JSON.stringify({ cases, invalidCases }));
