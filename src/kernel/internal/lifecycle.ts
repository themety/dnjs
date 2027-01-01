// Activation, exit and deactivation of the plugins.
import type { Events } from './events.ts';
import type { App, Plugin } from '../index.ts';

/** What the process that owns the kernel can do; plugins never see it. */
export interface Host {
  /** Activates the plugins in order. On failure deactivates the activated ones and rejects. */
  readonly start: () => Promise<void>;
  /** Deactivates without asking. */
  readonly shutdown: () => Promise<void>;
  /** Resolves when every plugin is deactivated. */
  readonly stopped: Promise<void>;
}

export interface Lifecycle extends Host {
  /** Deactivates if every plugin agrees. */
  readonly exit: () => Promise<void>;
  readonly isStopping: () => boolean;
}

export function createLifecycle(plugins: readonly Plugin[], app: App, { emit, guard }: Events): Lifecycle {
  const active: Plugin[] = [];
  const stopped = Promise.withResolvers<void>();
  let starting = false;
  let stopRequested = false;
  let asking = false;
  let stopping: Promise<void> | undefined;

  async function start(): Promise<void> {
    const ids = new Set(plugins.map((plugin) => plugin.id));
    if (ids.size !== plugins.length) throw new Error('plugin ids are not unique');
    starting = true;
    try {
      for (const plugin of plugins) {
        try {
          await plugin.activate(app);
        } catch (cause) {
          throw new Error(`plugin "${plugin.id}" failed to activate`, { cause });
        }
        active.push(plugin);
        if (stopRequested) break;
      }
    } catch (error) {
      starting = false;
      await shutdown();
      throw error;
    }
    starting = false;
    if (stopRequested) await shutdown();
    else emit('app.started');
  }

  async function deactivate(): Promise<void> {
    for (let plugin = active.pop(); plugin; plugin = active.pop()) {
      const current = plugin;
      await guard(() => current.deactivate?.());
    }
    stopped.resolve();
  }

  async function shutdown(): Promise<void> {
    // During activation start() finishes the job; waiting here would deadlock an activate() that waits for us.
    if (starting) {
      stopRequested = true;
      return;
    }
    if (!stopping) {
      // Assigned before the first deactivate() runs, so that its errors count as shutdown errors.
      const done = Promise.withResolvers<void>();
      stopping = done.promise;
      void deactivate().then(done.resolve, done.reject);
    }
    return stopping;
  }

  async function exit(): Promise<void> {
    // Also covers a call from canExit() or deactivate(), which must not wait for itself.
    if (asking || stopping) return;
    asking = true;
    for (const plugin of active.toReversed()) {
      let agreed = true;
      // A canExit() that fails counts as consent: otherwise the user could never quit.
      await guard(async () => {
        agreed = (await plugin.canExit?.()) !== false;
      });
      // A signal or a fatal error shut down while the plugin was asking: nothing is left to ask.
      if (stopping) break;
      if (!agreed) {
        asking = false;
        return;
      }
    }
    asking = false;
    await shutdown();
  }

  return {
    start,
    shutdown,
    exit,
    isStopping: () => stopping !== undefined,
    stopped: stopped.promise,
  };
}
