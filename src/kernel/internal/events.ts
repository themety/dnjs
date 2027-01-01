// Subscriptions, and the delivery of errors to whoever can show them.
import { inspect } from 'node:util';

export type Callback = (payload: unknown) => void | Promise<void>;

export interface Events {
  readonly on: (name: string, run: Callback) => () => void;
  readonly emit: (name: string, payload?: unknown) => void;
  /** Tells the subscribers of `app.error`, or the host when they cannot be told. */
  readonly report: (thrown: unknown) => void;
  /** Runs plugin code; a throw or a rejected promise is reported. */
  readonly guard: (run: () => void | Promise<void>) => Promise<void>;
}

/** `unreported` receives the errors no plugin can show. */
export function createEvents(unreported: (error: Error) => void, isStopping: () => boolean): Events {
  const listeners = new Map<string, Set<{ run: Callback }>>();
  let reporting = false;

  function on(name: string, run: Callback): () => void {
    const subscription = { run };
    const set = listeners.get(name) ?? new Set();
    listeners.set(name, set.add(subscription));
    return () => void set.delete(subscription);
  }

  function emit(name: string, payload?: unknown): void {
    // An error must not vanish because nothing shows errors yet.
    if (name === 'app.error' && !listeners.get(name)?.size) unreported(toError(payload));
    // A broken error listener must not report to itself.
    const fail = name === 'app.error' ? (thrown: unknown) => unreported(toError(thrown)) : report;
    // Listeners run synchronously up to their first await, in subscription order.
    // A copy: a listener may subscribe or unsubscribe.
    for (const { run } of Array.from(listeners.get(name) ?? [])) void attempt(() => run(payload), fail);
  }

  function emitError(error: Error): void {
    reporting = true;
    try {
      emit('app.error', error);
    } finally {
      reporting = false;
    }
  }

  function report(thrown: unknown): void {
    const error = toError(thrown);
    // An error listener that causes another error must not be told about it: that would not end.
    if (reporting) {
      unreported(error);
      return;
    }
    // While shutting down, the plugin that shows errors may be gone already.
    // Without subscribers emit() hands the error over itself.
    if (isStopping() && listeners.get('app.error')?.size) unreported(error);
    emitError(error);
  }

  return {
    on,
    emit,
    report,
    guard: (run) => attempt(run, report),
  };
}

function toError(thrown: unknown): Error {
  if (thrown instanceof Error) return thrown;
  // String() throws for some values; inspect() does not.
  return new Error(typeof thrown === 'string' ? thrown : inspect(thrown), { cause: thrown });
}

async function attempt(run: () => void | Promise<void>, fail: (thrown: unknown) => void): Promise<void> {
  try {
    await run();
  } catch (thrown) {
    fail(thrown);
  }
}
