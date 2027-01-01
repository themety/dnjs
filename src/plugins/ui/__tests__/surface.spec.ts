import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { createCanvas } from '../surface.ts';

/** CJK and emoji take two columns, nothing or a combining mark alone none. */
const measure = (grapheme: string) => (/^\p{M}*$/u.test(grapheme) ? 0 : /[中🚀]/u.test(grapheme) ? 2 : 1);
const plain = {};
const marked = { fg: '#ff0000' } as const;

function canvas(columns = 8, rows = 3) {
  const made = createCanvas(columns, rows, plain, measure);
  const lines = () => {
    const { cells } = made.frame();
    return Array.from({ length: rows }, (_, y) =>
      cells
        .slice(y * columns, (y + 1) * columns)
        .map((cell) => cell.char)
        .join(''),
    );
  };
  return { ...made, lines };
}

describe('surface', () => {
  test('restyles what is there, inside itself, a wide character as a whole', () => {
    const { surface, lines, frame } = canvas(6, 2);
    surface.text(0, 0, 'a中b中c', plain);
    surface.region(0, 0, 5, 2).restyle(2, -1, 9, 9, marked);
    assert.deepEqual(lines(), ['a中b中', '      ']);
    assert.deepEqual(
      frame().cells.map(({ style }) => style === marked),
      [false, true, true, true, true, true, false, false, true, true, true, false],
    );
  });
  test('cuts off what is outside, on every side', () => {
    const { surface, lines } = canvas();
    surface.text(-2, 0, 'abcdef', plain);
    surface.text(6, 1, 'xyz', plain);
    surface.text(0, 3, 'below', plain);
    surface.fill(-5, -5, 6, 8, plain, '.');
    assert.deepEqual(lines(), ['.def    ', '.     xy', '.       ']);
  });

  test('keeps a part inside its parent, in its own coordinates', () => {
    const { surface, lines } = canvas();
    const part = surface.region(5, 1, 10, 10);
    assert.deepEqual([part.origin, part.width, part.height], [{ x: 5, y: 1 }, 3, 2]);
    part.text(0, 0, 'abcd', plain);
    part.region(-1, 1, 3, 1).fill(0, 0, 9, 9, plain, '*');
    assert.deepEqual(lines(), ['        ', '     abc', '     ** ']);
    assert.equal(surface.region(20, 20, 3, 3).width, 0);
  });

  test('never shows half of a wide character', () => {
    const { surface, lines } = canvas(6, 1);
    surface.text(0, 0, '中中中', plain);
    surface.text(1, 0, 'a', plain);
    surface.text(4, 0, 'b', plain);
    assert.deepEqual(lines(), [' a中b ']);
    surface.region(0, 0, 3, 1).text(2, 0, '中', marked);
    assert.deepEqual(lines(), [' a  b ']);
  });

  test('fills with one-column characters only', () => {
    const { surface, lines } = canvas(4, 1);
    surface.fill(0, 0, 4, 1, plain, '中');
    assert.deepEqual(lines(), ['    ']);
    surface.fill(0, 0, 4, 1, plain, '');
    assert.deepEqual(lines(), ['    ']);
  });

  test('gives every column of a text the style, also where a wide character is cut', () => {
    const { surface, frame } = canvas(4, 1);
    surface.text(3, 0, '中', marked);
    assert.deepEqual(
      frame().cells.map((cell) => cell.style),
      [plain, plain, plain, marked],
    );
  });

  test('shows characters that have no picture as one column', () => {
    const { surface, lines } = canvas(8, 1);
    surface.text(0, 0, 'a\tb\ud800c\u0301d', plain);
    assert.deepEqual(lines(), ['a·b\ufffdc\u0301d  ']);
  });

  test('shows characters that would reorder or hide a name', () => {
    const { surface, lines } = canvas(8, 1);
    surface.text(0, 0, 'a\u202eb\u200bc', plain);
    assert.deepEqual(lines(), ['a·b·c   ']);
  });

  test('frames with double lines', () => {
    const { surface, lines } = canvas(4, 3);
    surface.frame(0, 0, 4, 3, plain);
    surface.frame(0, 0, 1, 1, marked);
    assert.deepEqual(lines(), ['╔══╗', '║  ║', '╚══╝']);
  });

  test('places the cursor on the screen, and not outside the surface', () => {
    const { surface, frame } = canvas();
    assert.equal(frame().cursor, undefined);
    surface.region(2, 1, 3, 1).cursor(5, 0);
    assert.equal(frame().cursor, undefined);
    surface.region(2, 1, 3, 1).cursor(1, 0);
    assert.deepEqual(frame().cursor, { x: 3, y: 1 });
  });
});
