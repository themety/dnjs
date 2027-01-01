import type { Plugin } from 'dnjs-app/app';
import type {} from 'dnjs-app/plugins/pi-terminal/contract';
import { createInput } from './input.ts';

export const input: Plugin = {
  id: 'input',
  activate(app) {
    const { service, receive } = createInput(
      (command) => void app.commands.execute(command),
      (command, run) => app.commands.register(command, run),
      () => app.events.emit('input.changed'),
    );
    app.provide('input', service);
    for (const type of ['key', 'text', 'click', 'wheel'] as const) {
      app.events.on(`terminal.${type}`, receive);
    }
  },
};
