import { lstat } from 'node:fs/promises';

/** Scheduling only: an existing/unreadable path conservatively skips warmup. */
export async function missingBuildCache(directory: string): Promise<boolean> {
  try {
    await lstat(directory);
    return false;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === 'ENOENT';
  }
}
