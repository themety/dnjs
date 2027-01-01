// F4: editing a text file, and not losing anything on the way.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { setImmediate } from 'node:timers/promises';
import { started } from './file-app.ts';

/** Reading, writing and reading the panels again take a few turns, and then a frame. */
async function settled() {
  for (let turn = 0; turn < 10; turn++) {
    await setImmediate();
  }
}

/** A read or a write that is not allowed. */
async function denied(path: string): Promise<never> {
  throw Object.assign(new Error('denied'), {
    name: 'FileError',
    code: 'permission',
    path,
  });
}

/** The cursor on `/text`. */
async function editing(content = 'first\nsecond\n') {
  const app = await started(60, 12);
  app.memory.writeFile('/text', content);
  await app.press('r', { ctrl: true });
  await app.goTo('text');
  const press = async (...key: Parameters<typeof app.press>) => {
    await app.press(...key);
    await settled();
  };
  const type = async (text: string) => {
    await app.type(text);
    await settled();
  };
  const open = () => press('f4');
  /** The lines inside the frame, up to the last one that is not empty. */
  const shown = () =>
    app.terminal
      .screen()
      .slice(1, -2)
      .map((line) => line.slice(1, -1).trimEnd())
      .join('\n')
      .trimEnd();
  const title = () => app.terminal.screen()[0] ?? '';
  const stored = () => app.memory.readFile('/text');
  /** Whether the window of the editor is there. */
  const isOpen = () => /F10 Close/.test(app.terminal.screen().at(-1) ?? '');
  return {
    ...app,
    press,
    type,
    open,
    shown,
    title,
    stored,
    isOpen,
  };
}

describe('editor', () => {
  test('F4 edits the file, and F2 saves it', async () => {
    const { host, open, press, type, shown, title, stored, terminal, screen } = await editing();
    assert.match(terminal.screen().at(-1) ?? '', /F4 Edit/);
    await open();
    assert.match(title(), /\[×\]═+ \/text ═+/);
    assert.equal(shown(), 'first\nsecond');
    assert.equal(terminal.screen().at(-1)?.trimEnd(), ' F2 Save  F10 Close  Ctrl+Z Undo  Alt+X Quit');
    assert.deepEqual(terminal.frame?.cursor, { x: 1, y: 1 });
    await press('end');
    await type('!');
    await press('enter');
    await press('tab');
    await type('new');
    assert.match(title(), /\/text \*/);
    assert.match(screen(), / 2:12 /);
    assert.equal(stored(), 'first\nsecond\n');
    await press('f2');
    assert.equal(stored(), 'first!\n\tnew\nsecond\n');
    assert.doesNotMatch(title(), /\*/);
    await press('z', { ctrl: true });
    assert.match(title(), /\*/);
    await press('s', { ctrl: true });
    assert.equal(stored(), 'first!\n\t\nsecond\n');
    await press('f10');
    assert.match(screen(), /F4 Edit/);
    // The panel shows the new size.
    assert.match(screen(), /text\s+│\s+16║/);
    await host.shutdown();
  });

  test('keeps the byte order mark and the line breaks, also those of a paste', async () => {
    const { host, open, press, terminal, stored, shown } = await editing('\ufeffa\r\nb');
    await open();
    assert.equal(shown(), 'a\nb');
    await press('down');
    await press('end');
    terminal.send({
      type: 'text',
      text: ' c d',
      pasted: true,
      original: '\nc\nd',
    });
    await settled();
    await press('f2');
    assert.equal(stored(), '\ufeffa\r\nb\r\nc\r\nd');
    await host.shutdown();
  });

  test('scrolls to keep the cursor in sight, and moves it with the pointer', async () => {
    const lines = Array.from({ length: 40 }, (_, i) => `row ${i + 1}`);
    lines[20] = `${'-'.repeat(80)}end`;
    const { host, open, press, type, shown, terminal } = await editing(lines.join('\n'));
    await open();
    await press('end', { ctrl: true });
    assert.equal(shown().split('\n').at(-1), 'row 40');
    await press('home', { ctrl: true });
    await press('pageDown');
    await press('pageDown');
    assert.match(shown(), /row 19/);
    await press('down');
    await press('down');
    await press('end');
    assert.match(shown(), /-end$/m);
    assert.equal(terminal.frame?.cursor?.x, 58);
    terminal.send({
      type: 'click',
      button: 'left',
      clicks: 1,
      x: 1,
      y: 1,
    });
    await settled();
    await type('>');
    assert.match(shown(), />/);
    terminal.send({
      type: 'wheel',
      delta: -1,
      x: 5,
      y: 5,
    });
    await settled();
    assert.equal(terminal.screen().at(-1)?.startsWith(' F2 Save'), true);
    await host.shutdown();
  });

  test('asks about changes when left by F10, twice Esc or the close button', async () => {
    const { host, open, press, type, stored, screen, terminal, isOpen } = await editing();
    await open();
    await press('escape');
    assert.equal(isOpen(), true);
    await press('escape');
    assert.equal(isOpen(), false);
    await open();
    await type('x');
    await press('f10');
    assert.match(screen(), /Save the changes\?/);
    // Esc dismisses the question, and nothing else.
    await press('escape');
    assert.doesNotMatch(screen(), /Save the changes/);
    assert.equal(isOpen(), true);
    terminal.send({
      type: 'click',
      button: 'left',
      clicks: 1,
      x: 3,
      y: 0,
    });
    await settled();
    assert.match(screen(), /Save the changes/);
    await press('tab');
    await press('enter');
    assert.equal(isOpen(), false);
    assert.equal(stored(), 'first\nsecond\n');
    await open();
    await type('y');
    await press('f10');
    await press('enter');
    assert.equal(isOpen(), false);
    assert.equal(stored(), 'yfirst\nsecond\n');
    await host.shutdown();
  });

  test('does not overwrite what changed on disk without asking', async () => {
    const { host, memory, open, press, type, stored, screen, title } = await editing();
    await open();
    await type('mine ');
    // The same length: only the content tells.
    memory.writeFile('/text', 'FIRST\nsecond\n');
    await press('f2');
    assert.match(screen(), /changed on disk/);
    await press('enter');
    assert.equal(stored(), 'FIRST\nsecond\n');
    assert.match(title(), /\*/);
    await press('f2');
    await press('left');
    await press('enter');
    assert.equal(stored(), 'mine first\nsecond\n');
    await memory.remove('/text');
    await type('!');
    await press('f2');
    assert.match(screen(), /deleted on disk/);
    await press('left');
    await press('enter');
    assert.equal(stored(), 'mine !first\nsecond\n');
    await host.shutdown();
  });

  test('stays open with the changes when they cannot be written', async () => {
    const { host, memory, open, press, type, stored, screen, shown } = await editing();
    await open();
    await type('x');
    const real = memory.write.bind(memory);
    memory.write = denied;
    await press('f10');
    await press('enter');
    assert.match(screen(), /Permission denied/);
    await press('enter');
    assert.equal(shown(), 'xfirst\nsecond');
    memory.write = real;
    await press('f2');
    assert.equal(stored(), 'xfirst\nsecond\n');
    await host.shutdown();
  });

  test('stays open for what is typed while the file is written on the way out', async () => {
    const { host, memory, open, press, type, stored, isOpen, title } = await editing();
    await open();
    await type('a');
    const real = memory.write.bind(memory);
    const written = Promise.withResolvers<void>();
    memory.write = async (path, content) => {
      await written.promise;
      await real(path, content);
    };
    await press('f10');
    await press('enter');
    await type('b');
    written.resolve();
    await settled();
    assert.equal(stored(), 'afirst\nsecond\n');
    assert.equal(isOpen(), true);
    assert.match(title(), /\*/);
    await host.shutdown();
  });

  test('does not quit over unsaved changes without asking', async () => {
    const { open, press, type, stored, screen, isOpen, terminal } = await editing();
    await open();
    await type('x');
    await press('x', { alt: true });
    assert.match(screen(), /Save the changes\?/);
    await press('escape');
    assert.equal(isOpen(), true);
    await press('x', { alt: true });
    await press('enter');
    assert.equal(stored(), 'xfirst\nsecond\n');
    assert.equal(terminal.state, 'stopped');
  });

  test('does not let a terminal too small to ask quit over unsaved changes', async () => {
    const { host, open, press, type, shown, terminal } = await editing();
    await open();
    await type('x');
    terminal.resize({ columns: 30, rows: 8 });
    await settled();
    await press('f10');
    await press('x', { alt: true });
    assert.equal(terminal.state, 'running');
    terminal.resize({ columns: 60, rows: 12 });
    await settled();
    assert.equal(shown(), 'xfirst\nsecond');
    await host.shutdown();
  });

  test('refuses what it could damage, and leaves the panels their keys', async () => {
    const { host, memory, open, press, screen, isOpen, goTo } = await editing('a\0b');
    await open();
    assert.match(screen(), /Not a text file/);
    await press('enter');
    memory.read = denied;
    await open();
    assert.match(screen(), /Permission denied/);
    await press('enter');
    await goTo('sub');
    await open();
    assert.equal(isOpen(), false);
    assert.doesNotMatch(screen(), /Edit ═/);
    await host.shutdown();
  });
});
