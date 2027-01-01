import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Terminal } from '@earendil-works/pi-tui';
import { createPiBackend } from '../backend.ts';
import type { InputEvent } from '../contract.ts';

const ENTER_SCREEN = '\x1b[?1049h';
const LEAVE_SCREEN = '\x1b[?1049l';

/** pi-tui renders on a timer. */
const rendered = () => new Promise((resolve) => setTimeout(resolve, 60));

const noop = () => {};

/** A started backend on a terminal that records what is written and lets the test type. */
async function started(drainInput: () => Promise<void> = async () => {}) {
  const written: string[] = [];
  const events: InputEvent[] = [];
  let input: (data: string) => void = noop;
  let resized: () => void = noop;
  const size = { columns: 20, rows: 3 };
  const terminal: Terminal = {
    get columns() {
      return size.columns;
    },
    get rows() {
      return size.rows;
    },
    kittyProtocolActive: false,
    start: (onInput, onResize) => {
      input = onInput;
      resized = onResize;
    },
    stop: noop,
    drainInput,
    write: (data) => void written.push(data),
    moveBy: noop,
    hideCursor: noop,
    showCursor: noop,
    clearLine: noop,
    clearFromCursor: noop,
    clearScreen: noop,
    setTitle: noop,
    setProgress: noop,
    setProgramStatus: noop,
  };
  const backend = createPiBackend(terminal);
  backend.start((event) => events.push(event));
  await rendered();
  return {
    backend,
    events,
    size,
    type: (data: string) => input(data),
    resize: () => resized(),
    /** Everything written since the last call. */
    output: () => written.splice(0).join(''),
  };
}

const draw = (backend: ReturnType<typeof createPiBackend>, value: string) =>
  backend.draw({
    columns: value.length,
    rows: 1,
    cells: value.split('').map((char) => ({ char, style: {} })),
  });

describe('pi-tui backend', () => {
  test('announces the initial size, then every change', async () => {
    const { backend, events, size, resize } = await started();
    size.columns = 30;
    resize();
    await rendered();
    assert.deepEqual(events, [
      {
        type: 'resize',
        columns: 20,
        rows: 3,
      },
      {
        type: 'resize',
        columns: 30,
        rows: 3,
      },
    ]);
    await backend.stop();
  });

  test('writes drawn frames to the alternate screen', async () => {
    const { backend, output } = await started();
    assert.ok(output().includes(ENTER_SCREEN));
    draw(backend, 'hello');
    await rendered();
    assert.match(output(), /hello/);
    await backend.stop();
  });

  test('reports keys, text, clicks, double clicks and the wheel', async () => {
    const { backend, events, type } = await started();
    events.length = 0;
    type('\x1b[A');
    type('q');
    for (const sequence of ['\x1b[<0;3;2M', '\x1b[<0;3;2m', '\x1b[<0;3;2M', '\x1b[<0;3;2m', '\x1b[<64;5;1M']) {
      type(sequence);
    }
    assert.deepEqual(
      events.map((event) => event.type),
      ['key', 'text', 'click', 'click', 'wheel'],
    );
    assert.deepEqual(events.slice(2), [
      {
        type: 'click',
        button: 'left',
        x: 2,
        y: 1,
        clicks: 1,
      },
      {
        type: 'click',
        button: 'left',
        x: 2,
        y: 1,
        clicks: 2,
      },
      {
        type: 'wheel',
        delta: -1,
        x: 4,
        y: 0,
      },
    ]);
    await backend.stop();
  });

  test('two quick presses of Esc are two keys', async () => {
    const { events, type } = await started();
    events.length = 0;
    type('\x1b\x1b');
    assert.deepEqual(
      events.map((event) => event.type === 'key' && [event.key, event.ctrl, event.alt]),
      [
        ['escape', false, false],
        ['escape', false, false],
      ],
    );
  });

  test('the search shortcut of pi-tui reaches the application', async () => {
    const { backend, events, type } = await started();
    events.length = 0;
    type('\x1b[102;6u');
    assert.deepEqual(events, [
      {
        type: 'key',
        key: 'f',
        ctrl: true,
        alt: false,
        shift: true,
      },
    ]);
    await backend.stop();
  });

  test('has a blinking underline for a cursor while it owns the terminal, and only then', async () => {
    const { backend, output } = await started();
    /** The shapes asked for since the last call, by their DECSCUSR number. */
    // oxlint-disable-next-line no-control-regex -- an escape sequence
    const shapes = () => Array.from(output().matchAll(/\x1b\[(\d) q/g), (match) => match[1]);
    assert.deepEqual(shapes(), ['3']);
    await backend.suspend();
    assert.deepEqual(shapes(), ['0']);
    await backend.resume();
    assert.deepEqual(shapes(), ['3']);
    await backend.stop();
    assert.deepEqual(shapes(), ['0']);
  });

  test('in the console writes one line and prints above it, and still reports input', async () => {
    const { backend, output, events, type } = await started();
    await backend.hide();
    assert.ok(output().includes(LEAVE_SCREEN));
    draw(backend, '> ls');
    // oxlint-disable-next-line no-control-regex -- escape sequences
    assert.match(output(), /\r\x1b\[K.*> ls.*\r\x1b\[\?25l/);
    backend.draw({
      columns: 4,
      rows: 1,
      cells: '> ls'.split('').map((char) => ({ char, style: {} })),
      cursor: { x: 2, y: 0 },
    });
    assert.ok(output().endsWith('\r\x1b[2C\x1b[?25h'));
    backend.print('a\x1bb');
    // oxlint-disable-next-line no-control-regex -- escape sequences
    assert.match(output(), /^\r\x1b\[Ka\?b\r\n.*> ls/s);
    events.length = 0;
    type('x');
    assert.deepEqual(events, [{ type: 'text', text: 'x' }]);
    await backend.show();
    const back = output();
    assert.ok(back.includes(ENTER_SCREEN));
    backend.print('not now');
    assert.equal(output(), '');
    await backend.stop();
  });

  test('reports a key once, not also when it is let go, on the screen and in the console', async () => {
    const { backend, events, type } = await started();
    for (const enter of [async () => {}, () => backend.hide()]) {
      await enter();
      events.length = 0;
      // Ctrl+O, a repeat of it, and the release; the release of a letter and of Enter.
      for (const data of ['\x1b[111;5u', '\x1b[111;5:2u', '\x1b[111;5:3u', '\x1b[97;1:3u', '\x1b[13;1:3u']) {
        type(data);
      }
      assert.deepEqual(
        events.map((event) => event.type === 'key' && event.key),
        ['o', 'o'],
      );
    }
    await backend.stop();
  });

  test('a program run from the console gets the terminal, and the console is there after it', async () => {
    const { backend, output, size } = await started();
    await backend.hide();
    draw(backend, 'line');
    output();
    await backend.suspend();
    const given = output();
    // The line is erased for the program to write in its place.
    assert.ok(given.startsWith('\r\x1b[K'));
    backend.print('not now');
    draw(backend, 'late');
    assert.equal(output(), '');
    await backend.resume();
    const taken = output();
    // A full row of spaces ends a line the program left open.
    assert.ok(taken.startsWith(`${' '.repeat(size.columns)}\r`));
    assert.ok(!taken.includes(ENTER_SCREEN));
    await backend.stop();
    assert.ok(output().includes('\r\x1b[K'));
  });

  test('suspend leaves the screen without copying the frame, resume returns to it', async () => {
    const { backend, output } = await started();
    draw(backend, 'secret');
    await rendered();
    output();
    await backend.suspend();
    const left = output();
    assert.ok(left.includes(LEAVE_SCREEN));
    assert.ok(!left.includes('secret'));
    await backend.resume();
    await rendered();
    const back = output();
    assert.ok(back.includes(ENTER_SCREEN));
    assert.match(back, /secret/);
    await backend.stop();
  });

  test('resume waits for a suspend that is still draining', async () => {
    const drained = Promise.withResolvers<void>();
    const { backend, output } = await started(() => drained.promise);
    output();
    const suspended = backend.suspend();
    const resumed = backend.resume();
    drained.resolve();
    await Promise.all([suspended, resumed]);
    draw(backend, 'again');
    await rendered();
    const written = output();
    assert.ok(written.lastIndexOf(ENTER_SCREEN) > written.lastIndexOf(LEAVE_SCREEN));
    assert.match(written, /again/);
    await backend.stop();
  });

  test('stop restores once, also while suspended, and resume after it does nothing', async () => {
    const { backend, output } = await started();
    await backend.suspend();
    output();
    await backend.stop();
    await backend.stop();
    await backend.resume();
    await rendered();
    assert.equal(output(), '');
  });
});
