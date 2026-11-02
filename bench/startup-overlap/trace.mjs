import { appendFileSync } from 'node:fs';
import { join } from 'node:path';
import { threadId } from 'node:worker_threads';

export function trace(event, details = {}) {
  const directory = process.env.IMAGEWAY_STARTUP_TRACE;
  if (directory)
    appendFileSync(
      join(directory, `${process.pid}-${threadId}.jsonl`),
      JSON.stringify({
        event,
        ns: process.hrtime.bigint().toString(),
        pid: process.pid,
        threadId,
        ...details,
      }) + '\n',
    );
}
