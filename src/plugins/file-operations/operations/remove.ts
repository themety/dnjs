// Removing files and directories with everything in them, asking where a choice is needed.
import type { FileSystems, FileType } from 'dnjs-app/plugins/filesystems/contract';
import { type AskFailure, createAttempt } from './attempt.ts';

export interface RemovalQuestions {
  /** A directory that is not empty. */
  confirmDirectory(location: string): Promise<'yes' | 'all' | 'no' | 'cancel'>;
  /** Something could not be read or removed. */
  failed: AskFailure;
  /** Work on `location` begins; `removed` entries are gone by now. */
  progress(location: string, removed: number): void;
}

/** `kept`: it is still there, by choice or after a failure. */
type Outcome = 'removed' | 'kept' | 'cancelled';

/**
 * Removes `locations`, a link as itself and never what it leads to. Stops between two entries once `signal`
 * is aborted, or when a question is answered with `cancel`.
 */
export async function removeTree(
  filesystems: FileSystems,
  locations: readonly string[],
  questions: RemovalQuestions,
  signal: AbortSignal,
): Promise<void> {
  let removed = 0;
  let allDirectories = false;
  const attempt = createAttempt(questions.failed, signal);

  /**
   * What is in a directory, looked at again right before: `list` follows links, and nothing may be removed
   * through one that has taken the place of the directory. The filesystem interface cannot do both at once.
   */
  const contents = (directory: string) =>
    attempt(directory, async () =>
      (await filesystems.stat(directory)).type === 'directory' ? filesystems.list(directory) : [],
    );

  /** Removes what is in a directory; `removed` when nothing is left in it. */
  const empty = async (directory: string): Promise<Outcome> => {
    let listed = await contents(directory);
    if (typeof listed === 'string') {
      return listed;
    }
    if (listed.value.length && !allDirectories) {
      const answer = await questions.confirmDirectory(directory);
      if (answer === 'cancel') {
        return 'cancelled';
      }
      if (answer === 'no') {
        return 'kept';
      }
      allDirectories = answer === 'all';
      // The answer may have taken long.
      listed = await contents(directory);
      if (typeof listed === 'string') {
        return listed;
      }
    }
    let outcome: Outcome = 'removed';
    for (const { name, type } of listed.value) {
      const child = await remove(filesystems.join(directory, name), type);
      if (child === 'cancelled') {
        return child;
      }
      if (child === 'kept') {
        outcome = child;
      }
    }
    return outcome;
  };

  const remove = async (location: string, type: FileType): Promise<Outcome> => {
    if (signal.aborted) {
      return 'cancelled';
    }
    questions.progress(location, removed);
    // A directory that keeps something stays, without a failure of its own.
    const emptied = type === 'directory' ? await empty(location) : 'removed';
    if (emptied !== 'removed') {
      return emptied;
    }
    const done = await attempt(location, () => filesystems.remove(location));
    if (typeof done === 'string') {
      return done;
    }
    removed++;
    return 'removed';
  };

  for (const location of locations) {
    const info = await attempt(location, () => filesystems.stat(location));
    if (info === 'cancelled' || (info !== 'kept' && (await remove(location, info.value.type)) === 'cancelled')) {
      return;
    }
  }
}
