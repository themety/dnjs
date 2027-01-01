import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { App, Plugin } from 'dnjs-app/app';
import type { InputEvent } from 'dnjs-app/plugins/pi-terminal/contract';
import { createKernel } from '../kernel/kernel.ts';
import { createMemoryTerminal } from './memory-terminal.ts';
import { createTerminalPlugin } from '../plugins/pi-terminal/plugin.ts';

/** The terminal plugin around a memory terminal, and a plugin that listens to it. */
async function started() {
  const terminal = createMemoryTerminal({ columns: 4, rows: 1 });
  const events: InputEvent[] = [];
  let app!: App;
  const listener: Plugin = {
    id: 'listener',
    activate(value) {
      app = value;
      for (const type of ['key', 'text', 'click', 'wheel', 'resize'] as const) {
        app.events.on(`terminal.${type}`, (event) => void events.push(event));
      }
    },
  };
  const host = createKernel([createTerminalPlugin('memory-terminal', () => terminal), listener], assert.fail);
  await host.start();
  return {
    terminal,
    events,
    app,
    host,
  };
}

describe('terminal plugin', () => {
  test('starts after every plugin subscribed, and passes input on', async () => {
    const { terminal, events, app, host } = await started();
    terminal.send({ type: 'text', text: 'x' });
    assert.deepEqual(events, [
      {
        type: 'resize',
        columns: 4,
        rows: 1,
      },
      { type: 'text', text: 'x' },
    ]);
    const style = {};
    app.terminal.draw({
      columns: 4,
      rows: 1,
      cells: ['a', '中', '', 'b'].map((char) => ({ char, style })),
    });
    assert.deepEqual(terminal.screen(), ['a中b']);
    assert.equal(app.terminal.measure('中'), 2);
    await host.shutdown();
    assert.equal(terminal.state, 'stopped');
  });

  test('holds SIGINT exactly while the terminal is handed over', async () => {
    const { terminal, app, host } = await started();
    await app.terminal.suspend();
    assert.equal(terminal.state, 'suspended');
    assert.equal(host.interruptHeld(), true);
    await assert.rejects(app.terminal.suspend(), /already handed over/);
    await app.terminal.resume();
    await app.terminal.resume();
    assert.equal(terminal.state, 'running');
    assert.equal(host.interruptHeld(), false);
    await host.shutdown();
  });

  test('a shutdown while handed over restores the terminal and releases SIGINT', async () => {
    const { terminal, app, host } = await started();
    await app.terminal.suspend();
    await host.shutdown();
    assert.equal(terminal.state, 'stopped');
    assert.equal(host.interruptHeld(), false);
  });

  test('SIGINT is released even if the terminal cannot be taken back', async () => {
    const terminal = createMemoryTerminal();
    terminal.resume = () => Promise.reject(new Error('no raw mode'));
    let app!: App;
    const probe: Plugin = {
      id: 'probe',
      activate: (value) => {
        app = value;
      },
    };
    const host = createKernel([createTerminalPlugin('memory-terminal', () => terminal), probe], assert.fail);
    await host.start();
    await app.terminal.suspend();
    await assert.rejects(app.terminal.resume(), /no raw mode/);
    assert.equal(host.interruptHeld(), false);
    await host.shutdown();
  });

  test('a missing terminal fails the start', async () => {
    const broken = createTerminalPlugin('broken', () => {
      throw new Error('no terminal');
    });
    await assert.rejects(createKernel([broken], assert.fail).start(), {
      message: 'plugin "broken" failed to activate',
    });
  });
});
