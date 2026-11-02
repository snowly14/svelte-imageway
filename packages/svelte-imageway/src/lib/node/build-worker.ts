import { parentPort, isMarkedAsUntransferable } from 'node:worker_threads';
import { transform, loadSharp } from './pipeline.js';
import { ImagewayError } from '../core/errors.js';
import type { TransformTask } from './pool.js';
// The private Vite pool owns IDs, finite admission and fatal-worker deadlines.
// Public runtime workers keep their original isolated single-job protocol.
type BuildMessage = { id: number; warm: true } | { id: number; task: TransformTask };
parentPort?.on('message', async (message: BuildMessage) => {
  const { id } = message;
  try {
    if ('warm' in message) {
      await loadSharp();
      parentPort!.postMessage({ id, warmed: true });
      return;
    }
    const { task } = message;
    const value = await transform(task.data, task.request, task.format, task.config, task.preview);
    const buffer = value.data.buffer;
    const transfer =
      buffer instanceof ArrayBuffer &&
      value.data.byteOffset === 0 &&
      buffer.byteLength === value.data.byteLength &&
      !isMarkedAsUntransferable(buffer);
    parentPort!.postMessage({ id, value }, transfer ? [buffer] : []);
  } catch (error) {
    const e =
      error instanceof ImagewayError
        ? error
        : new ImagewayError('WORKER', 'Image processing failed.', 500);
    parentPort!.postMessage({ id, error: { code: e.code, message: e.message, status: e.status } });
  }
});
