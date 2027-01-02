// The command line, running commands, and Ctrl+O, on the in-memory terminal with a shell that runs nothing.
import assert from 'node:assert/strict';
import { homedir } from 'node:os';
import { describe, test } from 'node:test';
import { setImmediate } from 'node:timers/promises';
import type { App, Plugin } from 'dnjs-app/app';
import type {} from 'dnjs-app/plugins/ui/contract';
import { createKernel } from '../kernel/kernel.ts';
import { createConsole } from '../plugins/console/index.ts';
import { fileOperations } from '../plugins/file-operations/index.ts';
import { filesystems } from '../plugins/filesystems/index.ts';
import { input } from '../plugins/input/index.ts';
import { menu } from '../plugins/menu/index.ts';
import { panels } from '../plugins/panels/index.ts';
import { state } from '../plugins/state/index.ts';
import { createTerminalPlugin } from '../plugins/pi-terminal/plugin.ts';
import { ui } from '../plugins/ui/index.ts';
import { theme } from '../plugins/ui/theme.ts';
import { createMemoryFileSystem } from './memory-fs.ts';
import { createMemoryTerminal } from './memory-terminal.ts';

/** A change of hands takes a few turns, and then a frame. */
async function settled() {
  for (let turn = 0; turn < 5; turn++) {
    await setImmediate();
  }
}

/** The panels on `/` with `/sub`, `/My Dir` and a file; `ran` are the commands the shell was given. */
async function started(columns = 80, rows = 12) {
  const memory = createMemoryFileSystem('file');
  await memory.createDirectory('/sub');
  await memory.createDirectory('/My Dir');
  memory.writeFile('/notes', 'x');
  const terminal = createMemoryTerminal({ columns, rows });
  const ran: [string, string, string][] = [];
  const shell: { said?: string; meanwhile?: () => void | Promise<void>; quitting?: AbortSignal } = {};
  const fake: Plugin = {
    id: 'memory-fs',
    activate: (app) => app.filesystems.register(memory),
  };
  let app!: App;
  const probe: Plugin = {
    id: 'probe',
    activate: (value) => void (app = value),
  };
  const commandConsole = createConsole(async (command, directory, signal) => {
    ran.push([command, directory, terminal.state]);
    shell.quitting = signal;
    await shell.meanwhile?.();
    return shell.said;
  });
  const terminalPlugin = createTerminalPlugin('memory-terminal', () => terminal);
  const host = createKernel(
    [input, menu, filesystems, fake, state, terminalPlugin, ui, panels, fileOperations, commandConsole, probe],
    assert.fail,
  );
  await host.start();
  await settled();
  const press = async (key: string, modifiers: { ctrl?: boolean; alt?: boolean } = {}) => {
    terminal.send({
      type: 'key',
      key,
      ctrl: false,
      alt: false,
      shift: false,
      ...modifiers,
    });
    await settled();
  };
  const type = async (text: string) => {
    terminal.send({ type: 'text', text });
    await settled();
  };
  /** Types a command and presses Enter. */
  const run = async (command: string) => {
    await type(command);
    await press('enter');
  };
  const lines = () => terminal.screen();
  return {
    app,
    host,
    memory,
    terminal,
    press,
    type,
    run,
    ran,
    shell,
    screen: () => lines().join('\n'),
    /** The command line: under the panels, or all there is in the console. */
    line: () => (terminal.state === 'hidden' ? lines()[0] : lines().at(-2))?.trimEnd(),
  };
}

describe('command line', () => {
  test('stands under the panels with their directory, and takes what is typed', async () => {
    const { host, terminal, line, type, press, app } = await started();
    assert.equal(line(), '/>');
    await type('ls -l');
    assert.equal(line(), '/> ls -l');
    assert.deepEqual(terminal.frame?.cursor, { x: 8, y: 10 });
    assert.equal(terminal.frame?.cells[10 * 80]?.style, theme.commandLine);
    assert.doesNotMatch(terminal.screen()[11] ?? '', /Ctrl\+O|Console/);
    // The panels keep their keys, and lend the line what edits it.
    await press('down');
    await press('left');
    await press('backspace');
    await press('delete');
    // `-l` is gone, the space before it stays.
    assert.equal(line(), '/> ls');
    assert.equal(terminal.frame?.cursor?.x, 6);
    assert.equal(app.panels.activeLocation, 'file:///');
    await host.shutdown();
  });

  test('Enter opens and Backspace goes up only while the line is empty', async () => {
    const { host, line, press, type, app, ran } = await started();
    await press('enter');
    assert.equal(app.panels.activeLocation, 'file:///My%20Dir');
    assert.equal(line(), '/My Dir>');
    await type('x');
    await press('backspace');
    assert.equal(app.panels.activeLocation, 'file:///My%20Dir');
    await press('backspace');
    assert.equal(app.panels.activeLocation, 'file:///');
    assert.deepEqual(ran, []);
    await host.shutdown();
  });

  test('two presses of Esc clear the line, one does not', async () => {
    const { host, line, press, type } = await started();
    await type('abc');
    await press('escape');
    await type('d');
    await press('escape');
    assert.equal(line(), '/> abcd');
    await press('escape');
    assert.equal(line(), '/>');
    await host.shutdown();
  });

  test('runs in the directory of the active panel, and returns to the panels', async () => {
    const { host, terminal, line, press, run, ran } = await started();
    await press('enter');
    await run('make all');
    // The program had the terminal, and the command stands above what it wrote.
    assert.deepEqual(ran, [['make all', '/My Dir', 'suspended']]);
    assert.deepEqual(terminal.printed, ['/My Dir> make all']);
    assert.equal(terminal.state, 'running');
    assert.equal(line(), '/My Dir>');
    assert.match(terminal.screen()[0] ?? '', /My Dir/);
    await host.shutdown();
  });

  test('a command given in the console leaves the console there', async () => {
    const { host, terminal, press, run, ran, app } = await started();
    await press('o', { ctrl: true });
    await run('make');
    await run('again');
    assert.equal(ran.length, 2);
    assert.equal(terminal.state, 'hidden');
    assert.equal(app.ui.hidden, true);
    assert.deepEqual(terminal.screen(), ['/>'.padEnd(79)]);
    await host.shutdown();
  });

  test('has the colors of the theme under the panels, and none of its own in the console', async () => {
    const { host, terminal, press, type } = await started();
    await type('ls');
    assert.equal(terminal.frame?.cells[10 * 80]?.style, theme.commandLine);
    await press('o', { ctrl: true });
    assert.ok(terminal.frame?.cells.every(({ style }) => Object.keys(style).length === 0));
    await host.shutdown();
  });

  test('says how a command failed, and reads the panels again after it', async () => {
    const { host, terminal, shell, memory, run, screen } = await started();
    shell.said = 'Exit code 2';
    shell.meanwhile = () => memory.writeFile('/made', '');
    await run('make');
    assert.deepEqual(terminal.printed, ['/> make', 'Exit code 2']);
    assert.match(screen(), /made/);
    await host.shutdown();
  });

  test('Ctrl+O hides the panels and brings them back as they were, with the line', async () => {
    const { host, terminal, line, press, type, app, screen } = await started();
    await press('down');
    await press('insert');
    await type('half');
    const before = screen();
    await press('o', { ctrl: true });
    assert.equal(terminal.state, 'hidden');
    assert.equal(line(), '/> half');
    // Keys of the panels do nothing there.
    await press('tab');
    await press('f8');
    await press('o', { ctrl: true });
    assert.equal(screen(), before);
    assert.equal(app.panels.selection.length, 1);
    await host.shutdown();
  });

  test('in the console Enter on an empty line gives another prompt, Ctrl+C drops the line', async () => {
    const { host, terminal, line, press, type, ran } = await started();
    await press('o', { ctrl: true });
    await press('enter');
    assert.deepEqual(terminal.printed, ['/> ']);
    await type('abc');
    await press('home');
    await type('x');
    assert.equal(line(), '/> xabc');
    await press('c', { ctrl: true });
    assert.equal(line(), '/>');
    assert.deepEqual(ran, []);
    await host.shutdown();
  });

  test('walks the history with Ctrl+E and Ctrl+X, and with the arrows in the console', async () => {
    const { host, line, press, type, run, ran } = await started();
    await run('first');
    await run('second');
    await run('second');
    await type('draft');
    // Under the panels the arrows are theirs.
    await press('up');
    assert.equal(line(), '/> draft');
    await press('e', { ctrl: true });
    assert.equal(line(), '/> second');
    await press('e', { ctrl: true });
    assert.equal(line(), '/> first');
    await press('x', { ctrl: true });
    await press('x', { ctrl: true });
    assert.equal(line(), '/> draft');
    await press('o', { ctrl: true });
    await press('up');
    assert.equal(line(), '/> second');
    await press('up');
    await press('up');
    assert.equal(line(), '/> first');
    await press('down');
    assert.equal(line(), '/> second');
    // An edited command is what the next walk starts from.
    await type('!');
    await press('e', { ctrl: true });
    await press('x', { ctrl: true });
    assert.equal(line(), '/> second!');
    await press('enter');
    assert.equal(ran.at(-1)?.[0], 'second!');
    await host.shutdown();
  });

  test('cd moves the active panel without a shell, and says why it cannot', async () => {
    const { host, terminal, line, press, run, ran, app, screen } = await started();
    for (const [command, location] of [
      ['cd sub', 'file:///sub'],
      ['cd ..', 'file:///'],
      ['cd "My Dir"', 'file:///My%20Dir'],
      ['cd /', 'file:///'],
    ] as const) {
      await run(command);
      assert.equal(app.panels.activeLocation, location, command);
      // The panels stay.
      assert.equal(terminal.state, 'running');
    }
    await run('cd nowhere');
    assert.match(screen(), /cd[\s\S]*nowhere[\s\S]*Not found/);
    await press('enter');
    await press('o', { ctrl: true });
    await run('cd notes');
    assert.deepEqual(terminal.printed, ['/> cd notes', 'cd: notes: Not a directory']);
    await run('cd sub');
    assert.equal(line(), '/sub>');
    assert.deepEqual(ran, []);
    // Anything more than `cd` is for the shell, and leaves the panel alone.
    await run('cd .. && make');
    assert.deepEqual(ran, [['cd .. && make', '/sub', 'suspended']]);
    assert.equal(app.panels.activeLocation, 'file:///sub');
    await run('cd');
    assert.equal(terminal.printed.at(-1), `cd: ${homedir()}: Not found`);
    await host.shutdown();
  });

  test('a question that comes up in the console brings the panels back', async () => {
    const { host, terminal, app, press, screen, line } = await started();
    await press('o', { ctrl: true });
    const answered = app.ui.message({ title: 'Note', text: 'Look.' });
    await settled();
    assert.equal(terminal.state, 'running');
    assert.match(screen(), /Look\./);
    await press('enter');
    await answered;
    assert.equal(line(), '/>');
    await host.shutdown();
  });

  test('a question that comes up while a program runs waits for it to end', async () => {
    const { host, terminal, app, shell, run, screen } = await started();
    const done = Promise.withResolvers<void>();
    shell.meanwhile = () => done.promise;
    await run('sleep');
    app.events.emit('app.error', new Error('something broke'));
    await settled();
    assert.equal(terminal.state, 'suspended');
    done.resolve();
    await settled();
    assert.equal(terminal.state, 'running');
    assert.match(screen(), /something broke/);
    await host.shutdown();
  });

  test('a shutdown ends the command that is running', async () => {
    const { host, terminal, shell, run } = await started();
    const done = Promise.withResolvers<void>();
    shell.meanwhile = () => done.promise;
    await run('sleep');
    assert.equal(shell.quitting?.aborted, false);
    await host.shutdown();
    assert.equal(shell.quitting?.aborted, true);
    assert.equal(terminal.state, 'stopped');
    done.resolve();
    await settled();
    assert.equal(terminal.state, 'stopped');
  });

  const windows = process.platform === 'win32';

  test('a cd that a shell would not understand is left to it', { skip: windows }, async () => {
    const { host, app, run, ran } = await started();
    await run('cd My Dir');
    assert.equal(app.panels.activeLocation, 'file:///');
    assert.equal(ran[0]?.[0], 'cd My Dir');
    await host.shutdown();
  });

  test('takes a name with spaces without quotes, as cmd.exe does', { skip: !windows }, async () => {
    const { host, app, run, ran } = await started();
    await run('cd My Dir');
    assert.equal(app.panels.activeLocation, 'file:///My%20Dir');
    assert.deepEqual(ran, []);
    await host.shutdown();
  });

  test('takes an escaped space as part of the name', { skip: windows }, async () => {
    const { host, app, run } = await started();
    await run('cd My\\ Dir');
    assert.equal(app.panels.activeLocation, 'file:///My%20Dir');
    await host.shutdown();
  });

  test('exit quits, from the panels and from the console, without a shell', async () => {
    for (const inConsole of [false, true]) {
      const { terminal, press, run, ran } = await started();
      if (inConsole) {
        await press('o', { ctrl: true });
      }
      await run(' exit ');
      assert.deepEqual([terminal.state, ran], ['stopped', []], String(inConsole));
    }
  });

  test('Alt+X quits from the console, F10 does not', async () => {
    const { terminal, press } = await started();
    await press('o', { ctrl: true });
    await press('f10');
    assert.equal(terminal.state, 'hidden');
    await press('x', { alt: true });
    assert.equal(terminal.state, 'stopped');
  });

  test('a long directory leaves room to type, and a dialog hides the cursor of the line', async () => {
    const { host, terminal, line, run, type, app } = await started(40, 10);
    await app.panels.go('file:///sub');
    for (const name of ['a-rather-long-directory-name', 'another-long-one']) {
      await app.filesystems.createDirectory(app.filesystems.join(app.panels.activeLocation, name));
      await run(`cd ${name}`);
    }
    await type('ls');
    assert.match(line() ?? '', /^~.*another-long-one> ls$/);
    assert.ok((terminal.frame?.cursor?.x ?? 40) < 40);
    const answered = app.ui.message({ title: 'Note', text: 'x' });
    await settled();
    assert.equal(terminal.frame?.cursor, undefined);
    terminal.send({
      type: 'key',
      key: 'enter',
      ctrl: false,
      alt: false,
      shift: false,
    });
    await answered;
    await host.shutdown();
  });
});
