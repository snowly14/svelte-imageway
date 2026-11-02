import workers, { isMainThread } from 'node:worker_threads';
import { syncBuiltinESMExports } from 'node:module';
import { trace } from './trace.mjs';

trace('process-preload');
if (isMainThread) {
  const Original = workers.Worker;
  workers.Worker = class ObservedWorker extends Original {
    constructor(...args) {
      trace('worker-create-start');
      super(...args);
      trace('worker-create-end', { worker: this.threadId });
      this.once('online', () => trace('worker-online', { worker: this.threadId }));
      this.on('message', (value) =>
        trace('worker-message', { worker: this.threadId, id: value?.id }),
      );
    }
    postMessage(value, ...rest) {
      trace('worker-dispatch', {
        worker: this.threadId,
        id: value?.id,
        bytes: value?.task?.data?.byteLength,
      });
      return super.postMessage(value, ...rest);
    }
  };
  syncBuiltinESMExports();
}
