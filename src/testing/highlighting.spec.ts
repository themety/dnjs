// Colors of program text in the editor and the viewer, and the reading of it in slices.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { setImmediate, setTimeout } from 'node:timers/promises';
import { theme } from '../plugins/ui/theme.ts';
import { started } from './file-app.ts';

/** Grammars are loaded, and texts read, in turns of their own. */
async function until(done: () => boolean) {
  for (let wait = 0; !done(); wait++) {
    assert.ok(wait < 500, 'it did not happen');
    await setTimeout(5);
  }
}

/** The application with `content` in `/name`, and the cursor on it. */
async function viewing(name: string, content: string) {
  const app = await started(60, 12);
  app.memory.writeFile(`/${name}`, content);
  await app.press('r', { ctrl: true });
  await app.goTo(name);
  /** The style of the cell at a column and a row inside the window. */
  const style = (x: number, y: number) => app.terminal.frame?.cells[(y + 1) * 60 + x + 1]?.style;
  /** The names of the theme's styles from a column on, one for each. */
  const kinds = (y: number, ...columns: number[]) =>
    columns.map((x) => Object.entries(theme).find(([, value]) => value === style(x, y))?.[0]);
  const press = async (...key: Parameters<typeof app.press>) => {
    await app.press(...key);
    await setImmediate();
  };
  return {
    ...app,
    kinds,
    press,
  };
}

const SOURCE = "// note\nconst answer = 'yes' + 42;\n\tif (answer) {}\n";

describe('highlighting in the editor', () => {
  test('colors comments, keywords, strings, numbers and symbols, also after tabs', async () => {
    const { host, press, kinds } = await viewing('a.ts', SOURCE);
    await press('f4');
    await until(() => kinds(0, 0)[0] === 'comment');
    // `const`, `answer`, `=`, `'yes'`, `+`, `42`.
    assert.deepEqual(kinds(1, 0, 6, 13, 15, 21, 23), ['keyword', 'text', 'symbol', 'string', 'symbol', 'number']);
    // The tab takes eight columns, `if` comes after it.
    assert.deepEqual(kinds(2, 7, 8, 11), ['text', 'keyword', 'symbol']);
    await host.shutdown();
  });

  test('follows edits, and undo', async () => {
    const { host, press, type, kinds } = await viewing('a.js', 'a\nlet b = 1;\n');
    await press('f4');
    await until(() => kinds(1, 0)[0] === 'keyword');
    await type('/*');
    await until(() => kinds(1, 0)[0] === 'comment');
    await press('z', { ctrl: true });
    await until(() => kinds(1, 0)[0] === 'keyword');
    // A line more above, and the colors move with the text.
    await press('enter');
    await until(() => kinds(2, 0)[0] === 'keyword');
    await host.shutdown();
  });

  test('colors what is in the window after scrolling sideways', async () => {
    const { host, press, kinds } = await viewing('a.js', `let ${'a'.repeat(100)} = 42;\n`);
    await press('f4');
    await until(() => kinds(0, 0)[0] === 'keyword');
    await press('end');
    // The window is 58 columns wide, the cursor in its last one, after `42;`.
    await until(() => kinds(0, 54)[0] === 'number');
    assert.deepEqual(kinds(0, 52, 56), ['symbol', 'symbol']);
    await host.shutdown();
  });

  test('leaves a file of no known language alone', async () => {
    const { host, press, kinds } = await viewing('notes.txt', SOURCE);
    await press('f4');
    await setTimeout(50);
    assert.deepEqual(kinds(0, 0), ['text']);
    await host.shutdown();
  });
});

describe('highlighting in the viewer', () => {
  test('colors the shown lines, after tabs and a mark of byte order, with breaks of either kind', async () => {
    const { host, press, kinds } = await viewing('a.py', '\ufeff# привет\r\n\tx = "ü" # тут\r\n');
    await press('f3');
    await until(() => kinds(0, 0)[0] === 'comment');
    assert.deepEqual(kinds(1, 8, 10, 12, 16), ['text', 'symbol', 'string', 'comment']);
    await host.shutdown();
  });

  test('colors a long line that is shown in pieces, and the lines after scrolling', async () => {
    const long = `const a = [${'1,'.repeat(3000)}];\n`;
    const { host, press, kinds } = await viewing('a.js', long + '// end\n'.repeat(20));
    await press('f3');
    await until(() => kinds(0, 0)[0] === 'keyword');
    // The second row goes on where the first piece of 4096 bytes ends.
    assert.deepEqual(kinds(1, 0, 1), ['symbol', 'number']);
    await press('down');
    await press('down');
    await until(() => kinds(0, 0)[0] === 'comment');
    await host.shutdown();
  });
});
