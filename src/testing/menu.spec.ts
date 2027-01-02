// The drop-down menu over the panels, with the commands its File menu runs.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { setImmediate } from 'node:timers/promises';
import type { Plugin } from 'dnjs-app/app';
import type {} from 'dnjs-app/plugins/menu/contract';
import { theme } from '../plugins/ui/theme.ts';
import { started } from './file-app.ts';

/** A second menu in the bar, with a submenu that holds one command. */
const more: Plugin = {
  id: 'more-menus',
  activate({ menu }) {
    // The entry first: its menus may come later.
    menu.add({
      parent: 'sort',
      label: 'Name',
      letter: 'N',
      command: 'panel.sortName',
      group: 1,
      order: 10,
    });
    menu.add({
      parent: 'panel',
      id: 'sort',
      label: 'Sort',
      letter: 'S',
      group: 1,
      order: 10,
    });
    // Entries under the submenu, as wide and as low as its shadow.
    for (const [at, command] of (['panel.sortDate', 'panel.sortSize', 'panel.refresh'] as const).entries()) {
      menu.add({
        parent: 'panel',
        label: `Another long entry ${at}`,
        letter: String(at),
        command,
        group: 1,
        order: 20 + at,
      });
    }
    menu.add({
      id: 'panel',
      label: 'Panel',
      letter: 'P',
      group: 1,
      order: 20,
    });
    menu.add({
      id: 'empty',
      label: 'Empty',
      letter: 'm',
      group: 1,
      order: 30,
    });
  },
};

async function withMenu(columns = 80, rows = 14, extensions: readonly Plugin[] = []) {
  const app = await started(columns, rows, extensions);
  app.memory.writeFile('/text', 'hello');
  await app.press('r', { ctrl: true });
  await app.goTo('text');
  const line = (y: number) => app.terminal.screen()[y] ?? '';
  return {
    ...app,
    line,
    isDropped: () => app.screen().includes('┌'),
    style: (x: number, y: number) => app.terminal.frame?.cells[y * columns + x]?.style,
    click: async (x: number, y: number) => {
      app.terminal.send({
        type: 'click',
        button: 'left',
        clicks: 1,
        x,
        y,
      });
      await setImmediate();
    },
  };
}

describe('menu', () => {
  test('F10 goes to the bar, Enter drops the File menu down as Dos Navigator draws it', async () => {
    const { host, terminal, press, line, style, isDropped } = await withMenu();
    // Not seen until it is called.
    assert.match(line(0), /^╔/);
    assert.match(line(13), /F10 Menu/);
    await press('f10');
    assert.equal(terminal.state, 'running');
    assert.deepEqual(
      [style(1, 0), style(2, 0), style(6, 0)],
      [theme.barSelected, theme.barSelectedKey, theme.barSelected],
    );
    assert.equal(isDropped(), false);
    assert.equal(line(0).trimEnd(), '  File');
    await press('enter');
    assert.deepEqual(
      terminal
        .screen()
        .slice(1, 10)
        .map((row) => row.slice(0, 24)),
      [
        ' ┌────────────────────┐ ',
        ' │ View            F3 │ ',
        ' │ Edit            F4 │ ',
        ' │ Copy...         F5 │ ',
        ' │ Rename/Move...  F6 │ ',
        ' │ Delete          F8 │ ',
        ' ├────────────────────┤ ',
        ' │ Exit         Alt-X │ ',
        ' └────────────────────┘ ',
      ],
    );
    assert.deepEqual([style(2, 2), style(3, 2), style(22, 2)], [theme.barSelected, theme.barSelectedKey, theme.bar]);
    // The shadow: two columns at the right, a row below.
    assert.deepEqual([style(24, 2), style(25, 9), style(2, 10)], [theme.shadow, theme.shadow, theme.shadow]);
    await host.shutdown();
  });

  test('is closed by Esc and F10, from the bar and from the menu, and takes all keys meanwhile', async () => {
    const { host, press, type, current, line, isDropped, screen } = await withMenu();
    for (const key of ['escape', 'f10']) {
      for (const deeper of [[], ['down']]) {
        await press('f10');
        for (const step of deeper) {
          await press(step);
        }
        await press('tab');
        await type('z');
        await press(key);
        assert.equal(isDropped(), false, key);
        assert.match(line(0), /^╔/, `${key} ${deeper.join()}`);
      }
    }
    assert.deepEqual(current(), ['file:///text']);
    assert.doesNotMatch(screen(), />z/);
    await host.shutdown();
  });

  test('moves round over the line, and comes back to what was chosen last', async () => {
    const { host, press, type, style, screen } = await withMenu();
    const selected = () => [2, 3, 4, 5, 6, 8].find((y) => style(2, y)?.bg === theme.barSelected.bg);
    await press('f', { alt: true });
    assert.equal(selected(), 2);
    await press('up');
    assert.equal(selected(), 8);
    await press('up');
    assert.equal(selected(), 6);
    await press('down');
    assert.equal(selected(), 8);
    await press('down');
    assert.equal(selected(), 2);
    await press('end');
    assert.equal(selected(), 8);
    await press('home');
    await press('down');
    await press('down');
    await press('enter');
    assert.match(screen(), /Copy/);
    await press('escape');
    await press('f10');
    await type('f');
    assert.equal(selected(), 4);
    await host.shutdown();
  });

  test('runs each command by its letter, its key and a click', async () => {
    const opened = [
      ['v', 'f3', 2, /hello/],
      ['e', 'f4', 3, /F2 Save/],
      ['c', 'f5', 4, /Copy file "text"/],
      ['r', 'f6', 5, /(Rename|Move)[^\n]*"text"/],
      ['d', 'f8', 6, /Delete "text"\?/],
    ] as const;
    for (const [letter, key, row, expected] of opened) {
      for (const way of ['letter', 'key', 'click']) {
        const app = await withMenu();
        await app.press('f10');
        await app.press('down');
        if (way === 'letter') {
          await app.type(letter);
        } else if (way === 'key') {
          await app.press(key);
        } else {
          await app.click(5, row);
        }
        assert.equal(app.isDropped() && app.line(1).startsWith(' ┌'), false);
        assert.match(app.screen(), expected, `${way} ${key}`);
        await app.host.shutdown();
      }
    }
  });

  test('Exit and Alt+X quit', async () => {
    for (const way of ['x', 'alt+x in the menu', 'alt+x']) {
      const { press, type, terminal } = await withMenu();
      if (way !== 'alt+x') {
        await press('f10');
        await press('down');
      }
      if (way === 'x') {
        await type('x');
      } else {
        await press('x', { alt: true });
      }
      assert.equal(terminal.state, 'stopped', way);
    }
  });

  test('a click on File opens it; one outside closes it without reaching what is under', async () => {
    const { host, click, current, isDropped } = await withMenu();
    await click(3, 0);
    assert.equal(isDropped(), true);
    // The title, the frame and the line do nothing.
    await click(3, 0);
    await click(1, 1);
    await click(5, 7);
    assert.equal(isDropped(), true);
    await click(60, 3);
    assert.equal(isDropped(), false);
    assert.deepEqual(current(), ['file:///text']);
    await host.shutdown();
  });

  test('a click on the top row calls the bar, where another on File drops the menu', async () => {
    const { host, click, line, isDropped } = await withMenu();
    await click(30, 0);
    assert.deepEqual([line(0).trimEnd(), isDropped()], ['  File', false]);
    await click(30, 0);
    assert.equal(line(0).trimEnd(), '  File');
    await click(3, 0);
    assert.equal(isDropped(), true);
    await click(60, 3);
    await click(30, 0);
    await click(30, 3);
    assert.match(line(0), /^╔/);
    await host.shutdown();
  });

  test('holds several menus and submenus, and moves between them as Dos Navigator does', async () => {
    const { host, press, type, click, line, screen, isDropped } = await withMenu(80, 14, [more]);
    await press('f10');
    assert.equal(line(0).trimEnd(), '  File  Panel');
    await press('right');
    await press('enter');
    assert.match(line(2), /│ Sort +► │/);
    await press('enter');
    assert.match(line(4), /│ Name +Ctrl-F3 │/);
    // Esc leaves a submenu only, then the whole menu.
    await press('escape');
    assert.doesNotMatch(screen(), /│ Name /);
    assert.equal(isDropped(), true);
    // Left goes along the bar, with the menu down.
    await press('left');
    assert.match(line(2), /│ View/);
    await press('p', { alt: true });
    await type('s');
    await type('n');
    assert.equal(isDropped(), false);
    await press('f', { alt: true });
    await click(10, 0);
    await click(12, 2);
    await click(14, 4);
    assert.equal(isDropped(), false);
    await host.shutdown();
  });

  test('a click under the shadow of a submenu still chooses in the menu below', async () => {
    const { host, press, click, line, isDropped } = await withMenu(80, 14, [more]);
    await press('f10');
    await press('right');
    await press('enter');
    await press('enter');
    // The second entry below `Sort`, where the shadow of the submenu falls on it.
    assert.match(line(4), /1  Ctrl-F6/);
    await click(27, 4);
    assert.equal(isDropped(), false);
    await host.shutdown();
  });

  test('leaves the wheel on the top row to the panel', async () => {
    const { host, terminal, current } = await withMenu();
    const before = current();
    terminal.send({
      type: 'wheel',
      delta: -1,
      x: 5,
      y: 0,
    });
    await setImmediate();
    assert.notDeepEqual(current(), before);
    await host.shutdown();
  });

  test('covers the bar where the screen is too low for it underneath', async () => {
    const { host, press, line } = await withMenu(40, 10);
    await press('f', { alt: true });
    assert.match(line(0), /^ ┌/);
    assert.match(line(8), /^ └/);
    await host.shutdown();
  });
});
