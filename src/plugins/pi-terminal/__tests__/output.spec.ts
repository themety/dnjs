import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { CURSOR_MARKER } from '@earendil-works/pi-tui';
import type { Cell, Style } from '../contract.ts';
import { toLines } from '../output.ts';

const plain: Style = {};
const cells = (chars: string[], style: Style = plain): Cell[] => chars.map((char) => ({ char, style }));

describe('rendering a frame', () => {
  test('one line per row, wide characters take their continuation cell', () => {
    const frame = {
      columns: 3,
      rows: 2,
      cells: cells(['中', '', 'a', 'b', 'c', 'd']),
    };
    assert.deepEqual(toLines(frame, 'truecolor'), ['\x1b[0m中a\x1b[0m', '\x1b[0mbcd\x1b[0m']);
  });

  test('colors are sent as truecolor, or as the nearest of 256', () => {
    const style: Style = {
      fg: '#ff0000',
      bg: '#0000ff',
      bold: true,
      inverse: true,
    };
    const frame = {
      columns: 1,
      rows: 1,
      cells: cells(['x'], style),
    };
    assert.deepEqual(toLines(frame, 'truecolor'), [
      '\x1b[0m\x1b[1m\x1b[7m\x1b[38;2;255;0;0m\x1b[48;2;0;0;255mx\x1b[0m',
    ]);
    assert.match(toLines(frame, '256color')[0] ?? '', /38;5;196.*48;5;21/);
  });

  test('the cursor is marked before its cell', () => {
    const frame = {
      columns: 2,
      rows: 1,
      cells: cells(['a', 'b']),
      cursor: { x: 1, y: 0 },
    };
    assert.deepEqual(toLines(frame, 'truecolor'), [`\x1b[0ma${CURSOR_MARKER}b\x1b[0m`]);
  });

  test('control characters never reach the terminal', () => {
    const frame = {
      columns: 2,
      rows: 1,
      cells: cells(['\x1b', '\x07']),
    };
    assert.deepEqual(toLines(frame, 'truecolor'), ['\x1b[0m??\x1b[0m']);
  });
});
