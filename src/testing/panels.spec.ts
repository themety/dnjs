// The panels over the filesystem facade, and on the screen.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { App, Plugin } from 'dnjs-app/app';
import type { Entry } from 'dnjs-app/plugins/filesystems/contract';
import type { Surface } from 'dnjs-app/plugins/ui/contract';
import { createKernel } from '../kernel/kernel.ts';
import { createFileSystems } from '../plugins/filesystems/filesystems.ts';
import { filesystems as filesystemsPlugin } from '../plugins/filesystems/index.ts';
import { input } from '../plugins/input/index.ts';
import { menu } from '../plugins/menu/index.ts';
import { groupOf } from '../plugins/panels/highlight.ts';
import { panels } from '../plugins/panels/index.ts';
import { drawn, started } from './panels-app.ts';
import { state } from '../plugins/state/index.ts';
import { createPanel } from '../plugins/panels/panel.ts';
import { createTerminalPlugin } from '../plugins/pi-terminal/plugin.ts';
import { ui } from '../plugins/ui/index.ts';
import { theme } from '../plugins/ui/theme.ts';
import { createMemoryFileSystem, type MemoryFileSystem } from './memory-fs.ts';
import { createMemoryTerminal } from './memory-terminal.ts';

async function setup(start = 'memory:///home') {
  const memory = createMemoryFileSystem();
  const filesystems = createFileSystems();
  filesystems.register(memory);
  for (const directory of ['/home', '/home/src', '/home/Docs', '/home/src/deep']) {
    await memory.createDirectory(directory);
  }
  for (const file of ['/home/file10', '/home/file2', '/home/Abc', '/home/abc']) {
    memory.writeFile(file, 'x');
  }
  let changes = 0;
  const panel = createPanel(filesystems, start, () => changes++);
  await panel.refresh();
  return {
    memory,
    filesystems,
    panel,
    names: () => panel.items.map((item) => item.name),
    current: () => panel.items[panel.cursor]?.name,
    changes: () => changes,
  };
}

const goTo = (panel: ReturnType<typeof createPanel>, name: string) =>
  panel.move(panel.items.findIndex((item) => item.name === name) - panel.cursor);

/** Both panels look alike at the start. */
const twice = (half: string) => half + half;

describe('panel', () => {
  test('lists directories first, numbers by value, after the way up', async () => {
    const { names, changes } = await setup();
    assert.deepEqual(names(), ['..', 'Docs', 'src', 'Abc', 'abc', 'file2', 'file10']);
    assert.ok(changes() > 0);
  });

  test('has no way up at the top', async () => {
    const { names } = await setup('memory:///');
    assert.deepEqual(names(), ['home']);
  });

  test('enters a directory and returns to it on the way out', async () => {
    const { panel, current } = await setup();
    goTo(panel, 'src');
    await panel.open();
    assert.deepEqual([panel.location, current()], ['memory:///home/src', '..']);
    await panel.open();
    assert.deepEqual([panel.location, current()], ['memory:///home', 'src']);
    await panel.leave();
    assert.deepEqual([panel.location, current()], ['memory:///', 'home']);
    await panel.leave();
    assert.equal(panel.location, 'memory:///');
  });

  test('follows a link to a directory, and does nothing on a file', async () => {
    const { panel, filesystems, current } = await setup();
    await filesystems.createLink('memory:///home/link', '/home/src');
    await panel.refresh();
    goTo(panel, 'file2');
    await panel.open();
    assert.deepEqual([panel.location, current()], ['memory:///home', 'file2']);
    goTo(panel, 'link');
    await panel.open();
    assert.equal(panel.location, 'memory:///home/link');
  });

  test('keeps the cursor inside the list', async () => {
    const { panel, current } = await setup();
    panel.move(-1);
    assert.equal(current(), '..');
    panel.move(Infinity);
    assert.equal(current(), 'file10');
    panel.move(-Infinity);
    assert.equal(current(), '..');
  });

  test('scrolls only as far as the cursor needs, and pages by what is visible', async () => {
    const { panel, current } = await setup();
    assert.equal(panel.scroll(3), 0);
    panel.page(1);
    assert.deepEqual([current(), panel.scroll(3)], ['Abc', 1]);
    panel.move(-1);
    assert.equal(panel.scroll(3), 1);
    panel.move(Infinity);
    assert.equal(panel.scroll(3), 4);
    // A taller panel leaves no empty rows at the end.
    assert.equal(panel.scroll(5), 2);
    assert.equal(panel.scroll(20), 0);
  });

  test('keeps the cursor on its name when the directory is read again', async () => {
    const { panel, memory, current } = await setup();
    goTo(panel, 'file2');
    memory.writeFile('/home/aaa', 'x');
    await panel.refresh();
    assert.equal(current(), 'file2');
    await memory.remove('/home/file2');
    await panel.refresh();
    assert.equal(current(), 'file10');
  });

  test('stays where it was when a directory cannot be read', async () => {
    const { panel, memory, names } = await setup();
    goTo(panel, 'src');
    await memory.remove('/home/src/deep');
    await memory.remove('/home/src');
    const before = names();
    await panel.open();
    assert.deepEqual([panel.location, panel.error, names()], ['memory:///home', 'Not found', before]);
    await panel.refresh();
    assert.equal(panel.error, undefined);
  });

  test('keeps no rows of a directory that is gone, and leaves it past a gone parent', async () => {
    const { panel, memory, names, current } = await setup();
    goTo(panel, 'src');
    await panel.open();
    goTo(panel, 'deep');
    await panel.open();
    await memory.remove('/home/src/deep');
    await memory.remove('/home/src');
    await panel.refresh();
    assert.deepEqual([names(), panel.error], [['..'], 'Not found']);
    await panel.open();
    assert.deepEqual([panel.location, current(), panel.error], ['memory:///home', '..', undefined]);
  });

  test('keeps a cursor moved while the directory was being read again', async () => {
    const { panel, current } = await setup();
    goTo(panel, 'src');
    const reading = panel.refresh();
    panel.move(1);
    await reading;
    assert.equal(current(), 'Abc');
  });

  test('reading again does not call the panel back from where it is going', async () => {
    const { panel } = await setup();
    goTo(panel, 'src');
    await Promise.all([panel.open(), panel.refresh()]);
    assert.equal(panel.location, 'memory:///home/src');
  });

  test('sorts by extension, date and size, directories first, and reverses on a second call', async () => {
    const { panel, memory, names, current } = await setup();
    for (const [name, content, day] of [
      ['Abc', '123', 2],
      ['abc', '1', 4],
      ['file2', '12', 1],
      ['file10', '1234', 3],
      ['.hidden', '', 5],
      ['a.zip', '', 6],
      ['b.md', '', 7],
    ] as const) {
      memory.writeFile(`/home/${name}`, content, new Date(2026, 0, day));
    }
    await panel.refresh();
    goTo(panel, 'file2');
    const files = () => names().slice(3);
    panel.sortBy('size');
    assert.deepEqual(files(), ['file10', 'Abc', 'file2', 'abc', '.hidden', 'a.zip', 'b.md']);
    assert.deepEqual([names().slice(0, 3), current()], [['..', 'Docs', 'src'], 'file2']);
    panel.sortBy('size');
    assert.deepEqual(files(), ['b.md', 'a.zip', '.hidden', 'abc', 'file2', 'Abc', 'file10']);
    panel.sortBy('date');
    assert.deepEqual(files(), ['b.md', 'a.zip', '.hidden', 'abc', 'file10', 'Abc', 'file2']);
    panel.sortBy('extension');
    assert.deepEqual(files(), ['.hidden', 'Abc', 'abc', 'file2', 'file10', 'b.md', 'a.zip']);
    panel.sortBy('name');
    assert.deepEqual(files(), ['.hidden', 'a.zip', 'Abc', 'abc', 'b.md', 'file2', 'file10']);
    // The order is kept in the next directory.
    panel.sortBy('name');
    goTo(panel, 'src');
    await panel.open();
    await panel.leave();
    assert.deepEqual(panel.sort, { key: 'name', reversed: true });
    assert.equal(files()[0], 'file10');
  });

  test('keeps marks with what they were put on', async () => {
    const { panel, memory } = await setup();
    const mark = (name: string) => {
      goTo(panel, name);
      panel.mark();
    };
    const marks = () => [...panel.marked].toSorted();
    for (const name of ['..', 'src', 'file2', 'file10', 'abc', 'abc']) {
      mark(name);
    }
    assert.deepEqual(marks(), ['file10', 'file2', 'src']);
    panel.sortBy('size');
    // Gone, and replaced by a directory of the same name.
    await memory.remove('/home/file2');
    await memory.remove('/home/file10');
    await memory.createDirectory('/home/file10');
    await panel.refresh();
    assert.deepEqual(marks(), ['src']);
    goTo(panel, 'Docs');
    await panel.open();
    await panel.leave();
    assert.deepEqual(marks(), []);
  });

  test('offers the way up when the first directory cannot be read', async () => {
    const { panel, names } = await setup('memory:///missing');
    assert.deepEqual([names(), panel.error], [['..'], 'Not found']);
    await panel.open();
    assert.deepEqual([panel.location, panel.error], ['memory:///', undefined]);
  });

  test('ignores an answer that arrives after a newer one', async () => {
    const { filesystems } = await setup();
    const answers = new Map<string, (entries: Entry[]) => void>();
    filesystems.list = (location) => new Promise((resolve) => answers.set(location, resolve));
    const panel = createPanel(filesystems, 'memory:///home', () => {});
    const first = panel.refresh();
    const second = panel.leave();
    answers.get('memory:///')?.([{ name: 'new', type: 'file' }]);
    answers.get('memory:///home')?.([{ name: 'old', type: 'file' }]);
    await Promise.all([first, second]);
    assert.deepEqual([panel.location, panel.items.map((item) => item.name)], ['memory:///', ['new']]);
  });
});

describe('panels plugin', () => {
  test('shows two panels of the start directory with name, size, date and time', async () => {
    const { lines, host } = await started();
    const [top, head, directory, ...files] = lines().slice(0, 5);
    assert.equal(top, twice('╔═════════════════ / ══════════════════╗'));
    assert.equal(head, twice('║Name ↑      │      Size│Date    │Time ║'));
    assert.match(directory ?? '', /^║sub {9}│ <SUB-DIR>│[ \d]\d-\d\d-\d\d│\d\d:\d\d║/);
    assert.deepEqual(files, [
      twice('║a very long~│         0│22-12-26│09:00║'),
      twice('║notes.txt   │     4,210│ 2-12-26│14:05║'),
    ]);
    await host.shutdown();
  });

  test('marks the cursor of the active panel only, and Tab moves it over', async () => {
    const { terminal, app, press, host } = await started();
    const cursorAt = (x: number) => terminal.frame?.cells[2 * 80 + x]?.style === theme.cursor;
    assert.deepEqual([cursorAt(1), cursorAt(41)], [true, false]);
    await press('enter');
    assert.deepEqual([app.panels.activeLocation, app.panels.otherLocation], ['file:///sub', 'file:///']);
    await press('tab');
    assert.deepEqual([cursorAt(1), cursorAt(41)], [false, true]);
    assert.deepEqual([app.panels.activeLocation, app.panels.otherLocation], ['file:///', 'file:///sub']);
    await host.shutdown();
  });

  test('walks with the keys, and tells about the item under the cursor', async () => {
    const { app, press, lines, host } = await started();
    await press('down');
    assert.match(lines()[9] ?? '', /^║a very long name that does not fit\.txt/);
    await press('home');
    await press('enter');
    assert.match(lines()[2] ?? '', /^║\.\. +│ <UP--DIR>/);
    await press('backspace');
    assert.equal(app.panels.activeLocation, 'file:///');
    await press('enter');
    await press('pageUp', true);
    assert.equal(app.panels.activeLocation, 'file:///');
    await host.shutdown();
  });

  test('reads both panels again on Ctrl+R, and says why a directory cannot be entered', async () => {
    const { memory, press, lines, host } = await started();
    memory.writeFile('/new.txt', '');
    await press('r', true);
    assert.equal(lines().filter((line) => line.includes('new.txt')).length, 1);
    assert.equal(lines().join('').split('new.txt').length - 1, 2);
    await memory.remove('/sub');
    await press('enter');
    assert.match(lines()[9] ?? '', /^║Not found /);
    await host.shutdown();
  });

  test('a click puts the cursor on a file and activates its panel, a double click opens', async () => {
    const { terminal, app, lines, host } = await started();
    const cursorAt = (x: number, y: number) => terminal.frame?.cells[y * 80 + x]?.style === theme.cursor;
    const click = async (x: number, y: number, clicks = 1, button: 'left' | 'right' = 'left') => {
      terminal.send({
        type: 'click',
        button,
        clicks,
        x,
        y,
      });
      await drawn();
    };
    await click(45, 4);
    assert.deepEqual([cursorAt(41, 4), cursorAt(1, 2)], [true, false]);
    // The frame and an empty row move no cursor.
    for (const [x, y, button] of [
      [45, 0, 'left'],
      [45, 7, 'left'],
      [45, 9, 'left'],
    ] as const) {
      await click(x, y, 1, button);
      assert.equal(cursorAt(41, 4), true, `${x},${y} ${button}`);
    }
    await click(3, 2);
    assert.equal(app.panels.activeLocation, 'file:///');
    assert.equal(cursorAt(1, 2), true);
    await click(3, 2, 2);
    assert.equal(app.panels.activeLocation, 'file:///sub');
    assert.match(lines()[2] ?? '', /^║\.\. /);
    await host.shutdown();
  });

  test('the wheel moves the cursor of the panel under it', async () => {
    const { terminal, host } = await started();
    const wheel = async (delta: 1 | -1) => {
      terminal.send({
        type: 'wheel',
        delta,
        x: 60,
        y: 5,
      });
      await drawn();
    };
    const cursorRow = () => [2, 3, 4].find((y) => terminal.frame?.cells[y * 80 + 41]?.style === theme.cursor);
    await wheel(1);
    assert.equal(cursorRow(), 4);
    await wheel(-1);
    assert.equal(cursorRow(), 2);
    await host.shutdown();
  });

  test('marks with Insert, Ctrl+T and the right button, and sums up what is marked', async () => {
    const { terminal, app, press, lines, host } = await started();
    const style = (x: number, y: number) => terminal.frame?.cells[y * 80 + x]?.style;
    const info = () => lines()[9]?.slice(1, 39).trimEnd();
    // The cursor alone is what an operation would act on, `..` never is.
    assert.deepEqual(app.panels.selection, ['file:///sub']);
    await press('down');
    await press('insert');
    assert.deepEqual(app.panels.selection, ['file:///a%20very%20long%20name%20that%20does%20not%20fit.txt']);
    assert.equal(info(), 'Selected: 1, 0 bytes');
    assert.deepEqual([style(1, 3), style(1, 4)], [theme.marked, theme.cursor]);
    await press('t', true);
    assert.equal(info(), 'Selected: 2, 4,210 bytes');
    assert.equal(style(1, 4), theme.cursorMarked);
    terminal.send({
      type: 'click',
      button: 'right',
      clicks: 1,
      x: 3,
      y: 2,
    });
    await drawn();
    assert.equal(info(), 'Selected: 3, 4,210 bytes');
    assert.equal(app.panels.selection.length, 3);
    await press('enter');
    assert.deepEqual(app.panels.selection, []);
    await host.shutdown();
  });

  test('a click in the same moment as a sort marks what was under the pointer', async () => {
    const { terminal, app, lines, host } = await started();
    assert.match(lines()[4] ?? '', /^║notes\.txt/);
    // Both arrive before the next frame: the list is sorted, the screen still shows the old order.
    terminal.send({
      type: 'key',
      key: 'f6',
      ctrl: true,
      alt: false,
      shift: false,
    });
    terminal.send({
      type: 'click',
      button: 'right',
      clicks: 1,
      x: 3,
      y: 4,
    });
    await drawn();
    assert.deepEqual(app.panels.selection, ['file:///notes.txt']);
    await host.shutdown();
  });

  test('a click on a column title sorts by it, and again the other way', async () => {
    const { terminal, app, lines, host } = await started();
    const header = () => lines()[1]?.slice(40);
    const click = async (x: number, button: 'left' | 'right' = 'left') => {
      terminal.send({
        type: 'click',
        button,
        clicks: 1,
        x,
        y: 1,
      });
      await drawn();
    };
    // The right panel: Name 41-52, Size 54-63, Date 65-72, Time 74-78.
    await click(54);
    assert.equal(header(), '║Name        │    Size ↓│Date    │Time ║');
    assert.equal(lines()[1]?.slice(0, 40), '║Name ↑      │      Size│Date    │Time ║');
    await click(63);
    assert.equal(header(), '║Name        │    Size ↑│Date    │Time ║');
    await click(65);
    assert.equal(header(), '║Name        │      Size│Date ↓  │Time ║');
    await click(78);
    assert.equal(header(), '║Name        │      Size│Date ↑  │Time ║');
    await click(41);
    assert.equal(header(), '║Name ↑      │      Size│Date    │Time ║');
    // The lines between the columns and the right button change nothing.
    await click(53);
    await click(54, 'right');
    assert.equal(header(), '║Name ↑      │      Size│Date    │Time ║');
    assert.deepEqual(app.panels.selection, ['file:///sub']);
    await host.shutdown();
  });

  test('shows the order in the header, also of a column that is not there', async () => {
    const { terminal, press, lines, host } = await started();
    const header = () => lines()[1]?.slice(0, 40);
    await press('f6', true);
    assert.equal(header(), '║Name        │    Size ↓│Date    │Time ║');
    assert.match(lines()[3] ?? '', /^║notes/);
    await press('f4', true);
    assert.equal(header(), '║Ext ↑       │      Size│Date    │Time ║');
    terminal.resize({ columns: 40, rows: 10 });
    await press('f5', true);
    assert.equal(lines()[1]?.slice(0, 20), '║Date ↓            ║');
    await press('f5', true);
    assert.equal(lines()[1]?.slice(0, 20), '║Date ↑            ║');
    await host.shutdown();
  });

  test('drops columns that leave no room for the name', async () => {
    const { terminal, lines, host } = await started();
    terminal.resize({ columns: 40, rows: 10 });
    assert.equal(lines()[1], '║Name ↑            ║║Name ↑            ║');
    terminal.resize({ columns: 60, rows: 12 });
    assert.equal(lines()[1], '║Name ↑           │      Size║║Name ↑           │      Size║');
    await host.shutdown();
  });
});

function group(name: string, directory = false, executable = false) {
  return groupOf({
    name,
    directory,
    executable,
    up: false,
  });
}

describe('highlight groups', () => {
  test('group files by extension, in either case, after what they are', () => {
    assert.deepEqual(
      [
        'setup.EXE',
        'a.tar.gz',
        'disk.r07',
        'disk.a12',
        'main.ts',
        'README',
        '.gitignore',
        'base.dbf',
        'old.bak',
        'photo.JPG',
        'movie.mkv',
      ].map((name) => group(name)),
      [
        'executable',
        'archive',
        'archive',
        'archive',
        'source',
        'document',
        'document',
        'data',
        'temporary',
        'image',
        undefined,
      ],
    );
    assert.equal(group('photos.zip', true), 'directory');
    assert.equal(group('backup.zip', false, true), 'executable');
  });

  test('color the whole row, under the colors of the cursor and of a mark', async () => {
    const { terminal, memory, press, host } = await started();
    memory.writeFile('/run', '');
    memory.makeExecutable('/run');
    memory.writeFile('/z.zip', '');
    await press('r', true);
    /** The name and the size of a row of the left panel, whose cursor is on `sub`. */
    const row = (y: number) => [1, 14].map((x) => terminal.frame?.cells[y * 80 + x]?.style);
    // `sub`, the long `.txt`, `notes.txt`, `run`, `z.zip`.
    await press('down');
    assert.deepEqual(row(3), [theme.cursor, theme.cursor]);
    assert.deepEqual(row(2), [theme.directory, theme.directory]);
    assert.deepEqual(row(4), [theme.document, theme.document]);
    assert.deepEqual(row(5), [theme.executable, theme.executable]);
    assert.deepEqual(row(6), [theme.archive, theme.archive]);
    await press('insert');
    assert.deepEqual(row(3), [theme.marked, theme.marked]);
    // A panel without the focus shows its current item as its group.
    await press('tab');
    assert.deepEqual(row(4), [theme.document, theme.document]);
    await host.shutdown();
  });
});

/** A footer that writes its name, where there is room for all of it. */
function footer(name: string, width: number) {
  return () => ({
    width: (available: number) => (available < width ? 0 : width),
    draw: (surface: Surface) => surface.text(0, 0, name, theme.text),
  });
}

describe('panel footers', () => {
  test('stand side by side on the bottom frame of each panel, until removed', async () => {
    const { app, lines, host } = await started();
    const remove = app.panels.addFooter(footer('one', 3));
    app.panels.addFooter(footer('two', 3));
    app.panels.addFooter(footer('too wide', 40));
    await drawn();
    assert.match(lines()[10] ?? '', /^╚one═two═+╝╚one═two═+╝$/);
    remove();
    await drawn();
    assert.match(lines()[10] ?? '', /^╚two═+╝╚two═+╝$/);
    await host.shutdown();
  });

  test('keep inside the frame, and one that throws leaves the others in place', async () => {
    const { app, lines, host } = await started();
    app.panels.addFooter(() => ({
      width: () => {
        throw new Error('broken');
      },
    }));
    app.panels.addFooter(footer('one', 3));
    app.panels.addFooter(() => ({
      width: (available) => available + 5,
      draw: (surface) => surface.fill(0, 0, surface.width, 1, theme.text, 'x'),
    }));
    await drawn();
    assert.match(lines().join('\n'), /a panel footer failed|broken/);
    assert.match(lines()[10] ?? '', /^╚one═x+╝╚one═x+╝$/);
    await host.shutdown();
  });
});

describe('saved directories', () => {
  const STATE = '/state/dnjs/state.json';

  test('the right panel opens where it was, the left one where the application started', async () => {
    const memory = await directories();
    const first = await session(memory, async (app) => {
      await app.panels.go('file:///b');
      await goRight('file:///a/deep')(app);
    });
    assert.deepEqual(first, ['file:///', 'file:///']);
    assert.deepEqual(await session(memory), ['file:///', 'file:///a/deep']);
    assert.deepEqual(JSON.parse(memory.readFile(STATE)), { 'panels.right': 'file:///a/deep' });
  });

  test('a removed directory gives way to the nearest one above it', async () => {
    const memory = await directories();
    await session(memory, goRight('file:///a/deep'));
    await memory.remove('/a/deep');
    assert.deepEqual(await session(memory), ['file:///', 'file:///a']);
  });

  test('a saved value that is no location starts the application as the first time', async () => {
    for (const value of [5, 'b', 'sftp://host/', null]) {
      const memory = await directories();
      await session(memory);
      memory.writeFile(STATE, JSON.stringify({ 'panels.right': value }));
      assert.deepEqual(await session(memory), ['file:///', 'file:///'], String(value));
    }
  });
});

/** One run of the application over the same files; `body` acts in it before it ends. */
async function session(memory: MemoryFileSystem, body: (app: App) => Promise<void> = async () => {}) {
  const terminal = createMemoryTerminal({ columns: 80, rows: 12 });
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
  const terminalPlugin = createTerminalPlugin('memory-terminal', () => terminal);
  const host = createKernel(
    [input, menu, filesystemsPlugin, fake, state, terminalPlugin, ui, panels, probe],
    assert.fail,
  );
  await host.start();
  await drawn();
  const opened = [app.panels.activeLocation, app.panels.otherLocation];
  await body(app);
  await host.shutdown();
  return opened;
}

/** Makes `location` the directory of the right panel. */
const goRight = (location: string) => async (app: App) => {
  await app.commands.execute('panel.switch');
  assert.equal(await app.panels.go(location), undefined);
};

async function directories() {
  const memory = createMemoryFileSystem('file');
  for (const directory of ['/a', '/a/deep', '/b']) {
    await memory.createDirectory(directory);
  }
  return memory;
}
