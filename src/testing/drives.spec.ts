// The drives plugin: the list for a panel and the letters on its frame, over the panels.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { drives } from '../plugins/drives/index.ts';
import { theme } from '../plugins/ui/theme.ts';
import { drawn, started } from './panels-app.ts';

describe('drives plugin', () => {
  test('lists the drives under each panel, with its own one lit, and goes to a clicked one', async () => {
    const { terminal, app, lines, locations, host } = await onDrives();
    const bottom = () => lines()[10];
    const lit = (x: number) => terminal.frame?.cells[10 * 80 + x]?.style === theme.driveCurrent;
    const click = async (x: number) => {
      terminal.send({
        type: 'click',
        button: 'left',
        clicks: 1,
        x,
        y: 10,
      });
      await drawn();
    };
    assert.match(bottom() ?? '', /^╚\[ C D \]═+╝╚\[ C D \]═+╝$/);
    // Left panel: C at 3, D at 5. The right one, on `/`, is on neither.
    assert.deepEqual([lit(3), lit(5), lit(43), lit(45)], [true, false, false, false]);
    await click(45);
    assert.deepEqual(locations(), ['file:///D%3A', 'file:///C%3A/inner']);
    assert.equal(lit(45), true);
    // The letter of its own drive reads it again; the brackets and spaces lead nowhere.
    for (const x of [45, 41, 42, 44, 47]) {
      await click(x);
      assert.equal(app.panels.activeLocation, 'file:///D%3A', `${x}`);
    }
    await click(43);
    assert.equal(app.panels.activeLocation, 'file:///C%3A');
    await click(3);
    assert.deepEqual(locations(), ['file:///C%3A/inner', 'file:///C%3A']);
    await host.shutdown();
  });

  test('closes the line up where the drives do not fit apart', async () => {
    const { terminal, memory, press, lines, host } = await onDrives();
    memory.roots = async () => Array.from('ABCDEFGHI', (letter) => `/${letter}:`);
    await press('r', true);
    terminal.resize({ columns: 40, rows: 10 });
    await drawn();
    assert.match(lines()[8] ?? '', /^╚\[ABCDEFGHI\]═+╝╚\[ABCDEFGHI\]═+╝$/);
    await host.shutdown();
  });

  test('leaves the line out where not every drive fits', async () => {
    const { terminal, memory, press, lines, host } = await onDrives();
    memory.roots = async () => Array.from('ABCDEFGHIJKLMNOPQ', (letter) => `/${letter}:`);
    await press('r', true);
    terminal.resize({ columns: 40, rows: 10 });
    await drawn();
    assert.match(lines()[8] ?? '', /^╚═+╝╚═+╝$/);
    await host.shutdown();
  });

  test('keeps the newest list of drives, also when an older one answers last', async () => {
    const { memory, press, lines, host } = await onDrives();
    const answers: ((roots: string[]) => void)[] = [];
    memory.roots = () => new Promise((resolve) => answers.push(resolve));
    await press('r', true);
    await press('r', true);
    answers[1]?.(['/N:']);
    await drawn();
    answers[0]?.(['/O:']);
    await drawn();
    assert.match(lines()[10] ?? '', /^╚\[ N \]/);
    await host.shutdown();
  });

  test('lists the drives with the one of the panel selected, and Esc changes nothing', async () => {
    const { lines, alt, press, locations, host } = await onDrives();
    await alt('f1');
    assert.match(lines().join('\n'), /Drive[\s\S]*\(•\) \/C:[\s\S]*\( \) \/D:/);
    await press('escape');
    assert.doesNotMatch(lines().join('\n'), /Drive/);
    assert.deepEqual(locations(), ['file:///C%3A/inner', 'file:///']);
    await host.shutdown();
  });

  test('moves a panel by arrows and Enter, or by the letter, and returns to where it was on a drive', async () => {
    const { alt, press, type, locations, host } = await onDrives();
    await alt('f1');
    await press('down');
    await press('enter');
    assert.deepEqual(locations(), ['file:///D%3A', 'file:///']);
    await alt('f1');
    await type('c');
    assert.deepEqual(locations(), ['file:///C%3A/inner', 'file:///']);
    // The other panel, without taking the focus, and with a memory of its own.
    await alt('f2');
    await type('C');
    assert.deepEqual(locations(), ['file:///C%3A/inner', 'file:///C%3A']);
    await host.shutdown();
  });

  test('goes to the top of a drive when where it was there is gone', async () => {
    const { memory, alt, type, locations, host } = await onDrives();
    await alt('f1');
    await type('d');
    await memory.remove('/C:/inner');
    await alt('f1');
    await type('c');
    assert.deepEqual(locations(), ['file:///C%3A', 'file:///']);
    await host.shutdown();
  });

  test('remembers a place left by another way, also while the list is open', async () => {
    const { app, alt, type, locations, host } = await onDrives();
    await app.panels.go('file:///D%3A/data');
    await alt('f1');
    await type('c');
    assert.deepEqual(locations(), ['file:///C%3A/inner', 'file:///']);
    await alt('f1');
    await app.panels.go('file:///D%3A/data');
    await drawn();
    await type('c');
    assert.deepEqual(locations(), ['file:///C%3A/inner', 'file:///']);
    await host.shutdown();
  });

  test('does not call the panel back after the user moved on from a slow return', async () => {
    const { memory, app, alt, type, locations, host } = await onDrives();
    await alt('f1');
    await type('d');
    const list = memory.list.bind(memory);
    const gate = Promise.withResolvers<void>();
    memory.list = async (path) => {
      if (path === '/C:/inner') {
        await gate.promise;
      }
      return list(path);
    };
    await alt('f1');
    await type('c');
    await app.panels.go('file:///D%3A/data');
    gate.resolve();
    await drawn();
    assert.equal(locations()[0], 'file:///D%3A/data');
    await host.shutdown();
  });

  test('opens one list however fast the key is pressed, and another letter does nothing', async () => {
    const { terminal, lines, press, type, locations, host } = await onDrives();
    const key = {
      type: 'key' as const,
      key: 'f1',
      ctrl: false,
      alt: true,
      shift: false,
    };
    terminal.send(key);
    terminal.send(key);
    await drawn();
    await type('x');
    assert.match(lines().join('\n'), /Drive/);
    await press('escape');
    assert.doesNotMatch(lines().join('\n'), /Drive/);
    assert.deepEqual(locations(), ['file:///C%3A/inner', 'file:///']);
    await host.shutdown();
  });
});

/** The application over a filesystem with the drives `C:` and `D:`, on `C:`. */
async function onDrives() {
  const app = await started(80, 12, [drives]);
  const { memory } = app;
  for (const directory of ['/C:', '/C:/inner', '/D:', '/D:/data']) {
    await memory.createDirectory(directory);
  }
  const parent = memory.parent.bind(memory);
  memory.parent = (path) => (path === '/C:' || path === '/D:' ? undefined : parent(path));
  memory.roots = async () => ['/C:', '/D:'];
  await app.app.panels.go('file:///C%3A/inner');
  // The drives are listed again with every refresh.
  await app.press('r', true);
  await drawn();
  const type = async (text: string) => {
    app.terminal.send({ type: 'text', text });
    await drawn();
  };
  const alt = async (name: string) => {
    app.terminal.send({
      type: 'key',
      key: name,
      ctrl: false,
      alt: true,
      shift: false,
    });
    await drawn();
  };
  return {
    ...app,
    type,
    alt,
    locations: () => [app.app.panels.activeLocation, app.app.panels.otherLocation],
  };
}
