// F3: a text file in a window of its own.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { setImmediate } from 'node:timers/promises';
import { started } from './file-app.ts';

/** A read that is not allowed. */
async function denied(path: string): Promise<Uint8Array> {
  throw Object.assign(new Error('denied'), {
    name: 'FileError',
    code: 'permission',
    path,
  });
}

/** Reading takes a few turns, and then a frame; the first frame of the window asks for a second read. */
async function settled() {
  for (let turn = 0; turn < 5; turn++) {
    await setImmediate();
  }
}

/** The cursor on `/text`, which has 30 lines; the fifth is wider than the screen. */
async function viewing(columns = 60, rows = 12) {
  const app = await started(columns, rows);
  const lines = Array.from({ length: 30 }, (_, i) => `row ${i + 1}`);
  lines[4] = `row 5 ${'-'.repeat(100)} end`;
  app.memory.writeFile('/text', lines.join('\n'));
  await app.press('r', { ctrl: true });
  await app.goTo('text');
  const press = async (...key: Parameters<typeof app.press>) => {
    await app.press(...key);
    await settled();
  };
  const open = () => press('f3');
  /** The lines inside the frame. */
  const shown = () =>
    app.terminal
      .screen()
      .slice(1, -2)
      .map((line) => line.slice(1, -1).trimEnd());
  return {
    ...app,
    press,
    open,
    shown,
  };
}

describe('viewer', () => {
  test('F3 covers the panels with the file, and says how to leave', async () => {
    const { host, open, press, shown, screen, terminal } = await viewing();
    assert.match(terminal.screen().at(-1) ?? '', /F3 View/);
    const panels = screen();
    await open();
    assert.match(terminal.screen()[0] ?? '', /^╔═\[×\]═+ \/text ═+╗$/);
    assert.deepEqual(shown().slice(0, 3), ['row 1', 'row 2', 'row 3']);
    assert.equal(shown().length, 9);
    assert.match(terminal.screen().at(-2) ?? '', /═ \d+% ═╝$/);
    // F10 closes the window here, and quitting is left to its other key.
    assert.equal(terminal.screen().at(-1)?.trimEnd(), ' F3 Close  Alt+X Quit');
    for (const key of ['escape', 'f3', 'f10']) {
      await press(key);
      assert.equal(screen(), panels, key);
      await open();
    }
    await host.shutdown();
  });

  test('walks by lines and pages, to the end and back, with the keys and the wheel', async () => {
    const { host, open, press, shown, terminal, screen } = await viewing();
    await open();
    await press('down');
    assert.equal(shown()[0], 'row 2');
    await press('pageDown');
    assert.equal(shown()[0], 'row 11');
    await press('pageUp');
    await press('up');
    assert.equal(shown()[0], 'row 1');
    await press('end');
    assert.deepEqual([shown()[0], shown().at(-1)], ['row 22', 'row 30']);
    assert.match(screen(), /100%/);
    await press('home');
    terminal.send({
      type: 'wheel',
      delta: 1,
      x: 5,
      y: 5,
    });
    await settled();
    assert.equal(shown()[0], 'row 4');
    // A taller window shows more.
    terminal.resize({ columns: 60, rows: 16 });
    await settled();
    assert.equal(shown().length, 13);
    assert.equal(shown().at(-1), 'row 16');
    await host.shutdown();
  });

  test('moves sideways to see a long line', async () => {
    const { host, open, press, shown, screen } = await viewing();
    await open();
    assert.ok(shown()[4]?.startsWith('row 5 ----'));
    for (let i = 0; i < 8; i++) {
      await press('right');
    }
    assert.match(shown()[4] ?? '', /^-+ end$/);
    assert.equal(shown()[0], '');
    assert.match(screen(), /\+64 /);
    for (let i = 0; i < 9; i++) {
      await press('left');
    }
    assert.equal(shown()[0], 'row 1');
    await host.shutdown();
  });

  test('takes no key of the panels, and the close button leaves it', async () => {
    const { host, open, press, terminal, screen, current, names } = await viewing();
    const panels = screen();
    await open();
    for (const key of ['tab', 'f5', 'f7', 'f8', 'insert', 'enter']) {
      await press(key);
    }
    terminal.send({
      type: 'click',
      button: 'left',
      clicks: 1,
      x: 3,
      y: 0,
    });
    await settled();
    assert.equal(screen(), panels);
    assert.deepEqual(current(), ['file:///text']);
    assert.deepEqual(await names(), ['sub', 'text']);
    await host.shutdown();
  });

  test('opens a file through a link, and nothing for a directory', async () => {
    const { host, memory, goTo, open, press, shown, screen } = await viewing();
    await memory.createLink('/link', '/text');
    await press('r', { ctrl: true });
    await press('home');
    // On `sub`.
    await open();
    assert.doesNotMatch(screen(), /\[×\]/);
    await goTo('text');
    await press('up');
    await open();
    assert.match(screen(), /\[×\][\s\S]*\/link/);
    assert.equal(shown()[0], 'row 1');
    await host.shutdown();
  });

  test('says why a file cannot be read, when opened or later', async () => {
    const { host, memory, open, press, screen } = await viewing();
    const real = memory.read.bind(memory);
    memory.read = denied;
    await open();
    assert.match(screen(), /View[\s\S]*\/text[\s\S]*Permission denied/);
    assert.doesNotMatch(screen(), /F3 Close/);
    await press('enter');
    memory.read = real;
    await open();
    memory.read = denied;
    await press('down');
    assert.match(screen(), /Permission denied/);
    await press('enter');
    assert.match(screen(), /F3 View/);
    await host.shutdown();
  });
});
