// Shared by the kernel specs.
import type { App, Plugin } from 'dnjs-app/app';
import { createKernel } from '../kernel.ts';

declare module 'dnjs-app/app' {
  interface BuiltinServices {
    testGreeter: { greet(): string };
  }
  interface Events {
    'test.changed': { path: string };
  }
  interface Commands {
    'test.ping': void;
    'test.open': string;
  }
}

export const noop = () => {};

/** A started application with one plugin that hands out the app. */
export async function started(extra: Plugin[] = []) {
  const unreported: string[] = [];
  const reported: string[] = [];
  let app!: App;
  const probe: Plugin = {
    id: 'probe',
    activate(value) {
      app = value;
      app.events.on('app.error', (error) => void reported.push(error.message));
    },
  };
  const host = createKernel([probe, ...extra], (error) => unreported.push(error.message));
  await host.start();
  return {
    host,
    app,
    reported,
    unreported,
  };
}

/** A plugin that writes what happens to it into `journal`. */
export function recorded(journal: string[], id: string, extra: Partial<Plugin> = {}): Plugin {
  return {
    id,
    activate: () => void journal.push(`+${id}`),
    deactivate: () => void journal.push(`-${id}`),
    ...extra,
  };
}

/** Lets the rejections of async listeners reach the kernel. */
export const settle = () => new Promise((resolve) => setImmediate(resolve));
