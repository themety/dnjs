import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { createTextBuffer, type TextBuffer } from '../buffer.ts';
import { decode, encode, MAX_LINE, MAX_SIZE } from '../content.ts';
import { createLayout } from '../layout.ts';

/** Two columns for what is not Latin or a mark, as the terminal would have it for these tests. */
const layout = createLayout((character) => (/[一-鿿]/.test(character) ? 2 : 1));
const buffered = (text: string) => createTextBuffer(text, layout);

/** The text with `|` at the cursor. */
function marked(buffer: TextBuffer): string {
  const { line, column } = buffer.cursor;
  return buffer.lines
    .map(({ text, end }, i) => (i === line ? `${text.slice(0, column)}|${text.slice(column)}` : text) + end)
    .join('');
}

describe('text buffer', () => {
  test('gives back what it was given, whatever the line breaks', () => {
    for (const text of ['', 'a', 'a\n', 'a\r\nb\nc\r\n', '\n\n', 'old mac\rline', '\r\n\r']) {
      assert.equal(buffered(text).toString(), text, JSON.stringify(text));
    }
  });

  test('types, breaks and joins lines the way the text breaks them', () => {
    const buffer = buffered('one\r\ntwo\r\n');
    buffer.move('end');
    buffer.insert('!');
    buffer.insert('\n');
    buffer.insert('new');
    assert.equal(marked(buffer), 'one!\r\nnew|\r\ntwo\r\n');
    buffer.move('home');
    buffer.erase('backspace');
    assert.equal(marked(buffer), 'one!|new\r\ntwo\r\n');
    buffer.move('end');
    buffer.erase('delete');
    assert.equal(marked(buffer), 'one!new|two\r\n');
    buffer.insert('\n\nx\n');
    assert.equal(marked(buffer), 'one!new\r\n\r\nx\r\n|two\r\n');
    buffer.move('start');
    buffer.erase('backspace');
    buffer.move('finish');
    buffer.erase('delete');
    assert.equal(marked(buffer), 'one!new\r\n\r\nx\r\ntwo\r\n|');
  });

  test('moves by characters as they are seen, and keeps the column up and down', () => {
    const buffer = buffered('a👍🏽é\n\tb\n漢字xy\nlonger line');
    buffer.move('right');
    buffer.move('right');
    assert.equal(marked(buffer).split('\n')[0], 'a👍🏽|é');
    buffer.erase('backspace');
    assert.equal(marked(buffer).split('\n')[0], 'a|é');
    buffer.move('down');
    // Column 1 is within the tab.
    assert.equal(buffer.cursor.column, 0);
    buffer.move('end');
    // The tab and `b` end at column 9, past the next line.
    buffer.move('down');
    assert.equal(buffer.cursor.column, 4);
    buffer.move('down');
    assert.equal(buffer.cursor.column, 9);
    buffer.move('up', 9);
    assert.equal(buffer.cursor.line, 0);
    buffer.move('left');
    buffer.move('left');
    buffer.move('left');
    assert.deepEqual(buffer.cursor, { line: 0, column: 0 });
    buffer.place(2, 3);
    // The second column of a wide character is that character.
    assert.equal(buffer.cursor.column, 1);
    buffer.place(99, 99);
    assert.deepEqual(buffer.cursor, { line: 3, column: 11 });
  });

  test('never leaves the cursor inside a character that an edit put together', () => {
    // Two halves of a flag.
    const buffer = buffered('\u{1F1FA}');
    buffer.insert('\u{1F1E6}');
    buffer.insert('x');
    assert.equal(buffer.toString(), '\u{1F1E6}\u{1F1FA}x');
  });

  test('takes back changes a word at a time, and knows when nothing is left of them', () => {
    const buffer = buffered('x');
    for (const character of 'ab cd') {
      buffer.insert(character);
    }
    assert.equal(buffer.toString(), 'ab cdx');
    assert.equal(buffer.modified, true);
    buffer.undo();
    assert.equal(marked(buffer), 'ab |x');
    buffer.undo();
    assert.equal(marked(buffer), 'ab|x');
    buffer.undo();
    assert.equal(marked(buffer), '|x');
    assert.equal(buffer.modified, false);
    buffer.undo();
    assert.equal(buffer.toString(), 'x');

    buffer.insert('1\n2\n3');
    buffer.erase('backspace');
    buffer.erase('backspace');
    buffer.undo();
    assert.equal(buffer.toString(), '1\n2\nx');
    buffer.undo();
    assert.equal(buffer.toString(), '1\n2\n3x');
    buffer.undo();
    assert.equal(buffer.toString(), 'x');
  });

  test('does not join typing to what was saved', () => {
    const buffer = buffered('');
    buffer.insert('a');
    buffer.saved(buffer.revision);
    buffer.insert('b');
    assert.equal(buffer.modified, true);
    buffer.undo();
    assert.equal(buffer.toString(), 'a');
    assert.equal(buffer.modified, false);
    buffer.undo();
    assert.equal(buffer.modified, true);
  });

  test('takes a paste of more lines than a call takes arguments', () => {
    const buffer = buffered('end');
    buffer.insert('line\n'.repeat(500_000));
    assert.equal(buffer.lines.length, 500_001);
    buffer.undo();
    assert.equal(buffer.toString(), 'end');
  });
});

describe('editable content', () => {
  test('keeps a byte order mark, and every byte of UTF-8', () => {
    const bytes = Buffer.from('\ufeffпривет\r\n漢字\x01\n');
    const decoded = decode(bytes);
    assert.ok(!('refused' in decoded));
    assert.equal(decoded.text, 'привет\r\n漢字\x01\n');
    assert.ok(Buffer.from(encode(decoded)).equals(bytes));
  });

  test('refuses what an edit could damage', () => {
    for (const [bytes, reason] of [
      [Buffer.from([0x61, 0xff]), /Not UTF-8/],
      [Buffer.from('a\0b'), /Not a text file/],
      [Buffer.alloc(MAX_SIZE + 1, 'a'), /Too large/],
      [Buffer.from('a'.repeat(MAX_LINE + 1)), /too long/],
    ] as const) {
      const decoded = decode(bytes);
      assert.ok('refused' in decoded);
      assert.match(decoded.refused, reason);
    }
  });
});
