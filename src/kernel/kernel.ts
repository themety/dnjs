// Assembles the kernel from its parts.
import { createCommands } from './internal/commands.ts';
import { createEvents } from './internal/events.ts';
import type { LogLevel, Plugin } from './index.ts';
import { createLifecycle, type Host, type Lifecycle } from './internal/lifecycle.ts';
import { createApp } from './internal/services.ts';

export interface KernelHost extends Host {
  /** While true, SIGINT belongs to a child process. */
  readonly interruptHeld: () => boolean;
}

/** `unreported` receives the errors no plugin can show. */
export function createKernel(plugins: readonly Plugin[], unreported: (error: Error) => void): KernelHost {
  // Both calls back into the lifecycle happen only once plugins run, after it exists.
  const events = createEvents(unreported, () => lifecycle.isStopping());
  const log = (level: LogLevel) => (message: string, error?: Error) =>
    events.emit('app.log', {
      level,
      message,
      error,
    });
  const holds = new Set<symbol>();
  const holdInterrupt = () => {
    const hold = Symbol('interrupt');
    holds.add(hold);
    return () => void holds.delete(hold);
  };
  const app = createApp({
    events: { on: events.on, emit: events.emit },
    commands: createCommands(events),
    log: {
      debug: log('debug'),
      info: log('info'),
      warn: log('warn'),
      error: log('error'),
    },
    holdInterrupt,
    exit: () => lifecycle.exit(),
  });

  const lifecycle: Lifecycle = createLifecycle(plugins, app, events);

  return { ...lifecycle, interruptHeld: () => holds.size > 0 };
}
