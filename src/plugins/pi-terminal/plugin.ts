// What every terminal plugin does with its backend, in the application and in tests.
import type { App, Plugin } from 'dnjs-app/app';
import type { Terminal, TerminalBackend } from './contract.ts';

/** `create` runs at activation, so a missing terminal fails the start. */
export function createTerminalPlugin(id: string, create: () => TerminalBackend): Plugin {
  let backend: TerminalBackend | undefined;
  let release: (() => void) | undefined;

  const handBack = () => {
    release?.();
    release = undefined;
  };

  const service = (app: App, terminal: TerminalBackend): Terminal => ({
    get size() {
      return terminal.size;
    },
    measure: (grapheme) => terminal.measure(grapheme),
    draw: (frame) => terminal.draw(frame),
    hide: () => terminal.hide(),
    show: () => terminal.show(),
    print: (text) => terminal.print(text),
    async suspend() {
      if (release) {
        throw new Error('the terminal is already handed over');
      }
      release = app.holdInterrupt();
      await terminal.suspend();
    },
    async resume() {
      try {
        await terminal.resume();
      } finally {
        // SIGINT must end the application again even if the terminal could not be taken back.
        handBack();
      }
    },
  });

  return {
    id,
    activate(app) {
      const terminal = create();
      backend = terminal;
      app.provide('terminal', service(app, terminal));
      app.events.on('app.started', () => terminal.start((event) => app.events.emit(`terminal.${event.type}`, event)));
    },
    async deactivate() {
      await backend?.stop();
      handBack();
    },
  };
}
