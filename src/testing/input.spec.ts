// From the bytes of a key to the command it runs: the terminal plugin, the kernel and the input plugin.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Plugin } from 'dnjs-app/app';
import { createKernel } from '../kernel/kernel.ts';
import { input } from '../plugins/input/index.ts';
import { createTerminalPlugin } from '../plugins/pi-terminal/plugin.ts';
import { createMemoryTerminal } from './memory-terminal.ts';

declare module 'dnjs-app/app' {
  interface Commands {
    'input.copy': void;
  }
}

describe('input plugin', () => {
  test('runs the command a plugin bound to a key of the terminal', async () => {
    const terminal = createMemoryTerminal();
    let copied = 0;
    const typed: string[] = [];
    const files: Plugin = {
      id: 'files',
      activate(app) {
        app.commands.register('input.copy', () => {
          copied++;
        });
        app.input.bind({
          context: 'global',
          key: 'f5',
          command: 'input.copy',
        });
        app.input.on('global', 'text', (event) => {
          typed.push(event.text);
          return true;
        });
      },
    };
    const host = createKernel([input, createTerminalPlugin('memory-terminal', () => terminal), files], assert.fail);
    await host.start();
    terminal.send({
      type: 'key',
      key: 'f5',
      ctrl: false,
      alt: false,
      shift: false,
    });
    terminal.send({ type: 'text', text: 'x' });
    assert.deepEqual([copied, typed], [1, ['x']]);
    await host.shutdown();
  });
});
