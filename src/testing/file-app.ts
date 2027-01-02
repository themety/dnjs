// The application with the panels and file operations over a filesystem in memory, standing in for the local one.
import assert from 'node:assert/strict';
import { setImmediate, setTimeout } from 'node:timers/promises';
import type { App, Plugin } from 'dnjs-app/app';
import { createKernel } from '../kernel/kernel.ts';
import { editor } from '../plugins/editor/index.ts';
import { fileOperations } from '../plugins/file-operations/index.ts';
import { filesystems } from '../plugins/filesystems/index.ts';
import { highlighting } from '../plugins/highlighting/index.ts';
import { input } from '../plugins/input/index.ts';
import { menu } from '../plugins/menu/index.ts';
import { panels } from '../plugins/panels/index.ts';
import { state } from '../plugins/state/index.ts';
import { createTerminalPlugin } from '../plugins/pi-terminal/plugin.ts';
import { ui } from '../plugins/ui/index.ts';
import { viewer } from '../plugins/viewer/index.ts';
import { createMemoryFileSystem } from './memory-fs.ts';
import { createMemoryTerminal } from './memory-terminal.ts';

/** Long enough for a new text of a progress window. */
export const shown = () => setTimeout(60);

export async function started(columns = 80, rows = 12, extensions: readonly Plugin[] = []) {
  const memory = createMemoryFileSystem('file');
  await memory.createDirectory('/sub');
  const terminal = createMemoryTerminal({ columns, rows });
  const fake: Plugin = {
    id: 'memory-fs',
    activate: (app) => app.filesystems.register(memory),
  };
  let app!: App;
  const probe: Plugin = {
    id: 'probe',
    activate: (value) => void (app = value),
  };
  const terminalPlugin = createTerminalPlugin('memory-terminal', () => terminal);
  const host = createKernel(
    [
      input,
      menu,
      filesystems,
      fake,
      state,
      terminalPlugin,
      ui,
      panels,
      fileOperations,
      highlighting,
      viewer,
      editor,
      ...extensions,
      probe,
    ],
    assert.fail,
  );
  await host.start();
  // A frame is drawn after the current turn.
  await setImmediate();
  const press = async (key: string, modifiers: { ctrl?: boolean; alt?: boolean; shift?: boolean } = {}) => {
    terminal.send({
      type: 'key',
      key,
      ctrl: false,
      alt: false,
      shift: false,
      ...modifiers,
    });
    await setImmediate();
  };
  const type = async (text: string) => {
    terminal.send({ type: 'text', text });
    await setImmediate();
  };
  /** What the cursor of the active panel is on, or what is marked. */
  const current = () => app.panels.selection;
  /** Puts the cursor on an item of the root directory in the active panel. */
  const goTo = async (name: string) => {
    await press('home');
    for (let steps = 0; current()[0] !== `file:///${name}`; steps++) {
      assert.ok(steps < 20, `not in the list: ${name}`);
      await press('down');
    }
  };
  return {
    memory,
    terminal,
    host,
    current,
    press,
    type,
    screen: () => terminal.screen().join('\n'),
    names: async (path = '/') => (await memory.list(path)).map(({ name }) => name).toSorted(),
    goTo,
  };
}
