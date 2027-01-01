import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { createPager, MAX_LINE } from '../pager.ts';

/** A pager over `content` that shows `rows` lines; `longest` is the most one read asked for. */
async function paged(content: string | Buffer, rows: number) {
  const bytes = Buffer.from(content);
  const asked = { longest: 0 };
  const pager = createPager(async (offset, length) => {
    asked.longest = Math.max(asked.longest, length);
    return bytes.subarray(offset, offset + length);
  }, bytes.length);
  await pager.show(rows);
  return { pager, asked };
}

/** Enough lines of different lengths to need many reads. */
const many = Array.from({ length: 20_000 }, (_, i) => `line ${i} ${'x'.repeat(i % 37)}`);
const numbers = (lines: readonly string[]) => lines.map((line) => Number(line.split(' ')[1]));

describe('pager', () => {
  test('walks a large file by lines in both directions, reading a piece at a time', async () => {
    const { pager, asked } = await paged(`${many.join('\n')}\n`, 3);
    assert.deepEqual(pager.lines, many.slice(0, 3));
    await pager.move(5000);
    assert.deepEqual(pager.lines, many.slice(5000, 5003));
    await pager.move(-4999);
    assert.deepEqual(numbers(pager.lines), [1, 2, 3]);
    await pager.move(-10);
    assert.deepEqual(numbers(pager.lines), [0, 1, 2]);
    await pager.toEnd();
    assert.deepEqual(numbers(pager.lines), [19_997, 19_998, 19_999]);
    assert.equal(pager.seen, 1);
    await pager.move(-3000);
    assert.deepEqual(numbers(pager.lines), [16_997, 16_998, 16_999]);
    await pager.move(1_000_000);
    assert.deepEqual(numbers(pager.lines), [19_997, 19_998, 19_999]);
    await pager.toStart();
    assert.deepEqual(numbers(pager.lines), [0, 1, 2]);
    assert.ok(asked.longest <= 64 * 1024);
  });

  test('keeps the end in the last row, and shows all of a short or empty file', async () => {
    const { pager } = await paged('a\r\nb\n\nlast', 10);
    assert.deepEqual(pager.lines, ['a', 'b', '', 'last']);
    await pager.move(3);
    assert.deepEqual(pager.lines, ['a', 'b', '', 'last']);
    await pager.show(2);
    await pager.move(9);
    assert.deepEqual(pager.lines, ['', 'last']);
    const empty = await paged('', 4);
    await empty.pager.toEnd();
    assert.deepEqual([empty.pager.lines, empty.pager.seen], [[], 1]);
  });

  test('breaks a line without end, between characters, and walks back over the pieces', async () => {
    // A two-byte character stands across the place of the first cut.
    const long = `${'a'.repeat(MAX_LINE - 1)}é${'b'.repeat(40 * MAX_LINE)}`;
    const { pager } = await paged(long, 2);
    assert.equal(pager.lines[0], 'a'.repeat(MAX_LINE - 1));
    assert.equal(pager.lines[1]?.slice(0, 2), 'éb');
    await pager.toEnd();
    assert.ok(pager.lines.every((line) => /^b+$/.test(line)));
    await pager.move(-100);
    assert.match(pager.lines[0] ?? '', /^a+$/);
  });

  test('expands tabs to columns of eight', async () => {
    const { pager } = await paged('\ta\tbc\t\n123456789\tx', 2);
    assert.deepEqual(pager.lines, ['        a       bc      ', '123456789       x']);
  });
});
