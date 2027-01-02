// The application with the panels over a filesystem in memory, standing in for the local one.
import assert from 'node:assert/strict';
import type { App, Plugin } from 'dnjs-app/app';
import { createKernel } from '../kernel/kernel.ts';
import { filesystems as filesystemsPlugin } from '../plugins/filesystems/index.ts';
import { input } from '../plugins/input/index.ts';
import { menu } from '../plugins/menu/index.ts';
import { panels } from '../plugins/panels/index.ts';
import { createTerminalPlugin } from '../plugins/pi-terminal/plugin.ts';
import { state } from '../plugins/state/index.ts';
import { ui } from '../plugins/ui/index.ts';
import { createMemoryFileSystem } from './memory-fs.ts';
import { createMemoryTerminal } from './memory-terminal.ts';

/** The application with a filesystem in memory, standing in for the local one. */
/** `extensions` are activated after the panels. */
export async function started(columns = 80, rows = 12, extensions: readonly Plugin[] = []) {
  const memory = createMemoryFileSystem('file');
  await memory.createDirectory('/sub');
  memory.writeFile('/notes.txt', 'x'.repeat(4210), new Date(2026, 11, 2, 14, 5));
  memory.writeFile('/a very long name that does not fit.txt', '', new Date(2026, 11, 22, 9, 0));
  const terminal = createMemoryTerminal({ columns, rows });
  let app!: App;
  const probe: Plugin = {
    id: 'probe',
    activate(value) {
      app = value;
    },
  };
  const fake: Plugin = {
    id: 'memory-fs',
    activate: (value) => value.filesystems.register(memory),
  };
  const host = createKernel(
    [
      input,
      menu,
      filesystemsPlugin,
      fake,
      state,
      createTerminalPlugin('memory-terminal', () => terminal),
      ui,
      panels,
      ...extensions,
      probe,
    ],
    assert.fail,
  );
  await host.start();
  await drawn();
  const press = async (name: string, ctrl = false) => {
    terminal.send({
      type: 'key',
      key: name,
      ctrl,
      alt: false,
      shift: false,
    });
    await drawn();
  };
  return {
    memory,
    terminal,
    app,
    host,
    press,
    lines: () => terminal.screen(),
  };
}

/** Listing and drawing happen after the current turn. */
export const drawn = () => new Promise((resolve) => setImmediate(resolve));
