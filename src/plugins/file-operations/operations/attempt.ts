// One step of an operation on files, repeated or given up as the user says when it fails.

export type FailureAnswer = 'skip' | 'skipAll' | 'retry' | 'cancel';

/** Something could not be done with `location`. */
export type AskFailure = (location: string, error: unknown) => Promise<FailureAnswer>;

/** `kept`: the step was given up; `cancelled`: the whole operation ends. */
export type Attempt = <T>(location: string, run: () => Promise<T>) => Promise<{ value: T } | 'kept' | 'cancelled'>;

/** Nothing is tried once `signal` is aborted. After `skipAll` failures are no longer asked about. */
export function createAttempt(failed: AskFailure, signal: AbortSignal): Attempt {
  let skipFailures = false;
  return async (location, run) => {
    for (;;) {
      if (signal.aborted) {
        return 'cancelled';
      }
      try {
        return { value: await run() };
      } catch (error) {
        const answer = skipFailures ? 'skip' : await failed(location, error);
        if (answer === 'cancel') {
          return 'cancelled';
        }
        if (answer !== 'retry') {
          skipFailures ||= answer === 'skipAll';
          return 'kept';
        }
      }
    }
  };
}
