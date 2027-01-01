import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { format } from '../format.ts';

describe('columns', () => {
  test('group digits, and count what does not fit in larger units', () => {
    assert.equal(format.size(0, 10), '0');
    assert.equal(format.size(21_870, 10), '21,870');
    assert.equal(format.size(99_999_999, 10), '99,999,999');
    assert.equal(format.size(100_000_000, 10), '97,656K');
    assert.equal(format.size(5 * 1024 ** 4, 10), '5,242,880M');
  });

  test('write date and time as Dos Navigator does, in local time', () => {
    const date = new Date(1993, 3, 7, 9, 5);
    assert.deepEqual([format.date(date), format.time(date)], [' 7-04-93', '09:05']);
    assert.equal(format.date(new Date(2026, 11, 22)), '22-12-26');
  });
});
