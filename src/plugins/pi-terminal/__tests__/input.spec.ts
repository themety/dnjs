import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { createDecoder } from '../input.ts';

const key = (name: string, modifiers: { ctrl?: boolean; alt?: boolean; shift?: boolean } = {}) => ({
  type: 'key',
  key: name,
  ctrl: false,
  alt: false,
  shift: false,
  ...modifiers,
});

const text = (value: string) => ({ type: 'text', text: value });

describe('input decoding', () => {
  test('keys, including the variants terminals send for one key', () => {
    const decode = createDecoder();
    const cases = [
      ['\x1b[A', key('up')],
      ['\x1b[5~', key('pageUp')],
      ['\x1b[H', key('home')],
      ['\x1b[1~', key('home')],
      ['\x1b[4~', key('end')],
      ['\x1bOS', key('f4')],
      ['\x1b[14~', key('f4')],
      ['\x1b[1;5R', key('f3', { ctrl: true })],
      ['\x1b[1;3P', key('f1', { alt: true })],
      ['\x1b[1;3Q', key('f2', { alt: true })],
      ['\x1b[1;2R', key('f3', { shift: true })],
      ['\x1b[1;5S', key('f4', { ctrl: true })],
      ['\x1b[15;5~', key('f5', { ctrl: true })],
      ['\x1b[21~', key('f10')],
      ['\r', key('enter')],
      ['\t', key('tab')],
      ['\x1b', key('escape')],
      ['\x7f', key('backspace')],
      ['\x03', key('c', { ctrl: true })],
      ['\x1bx', key('x', { alt: true })],
      ['\x1b[Z', key('tab', { shift: true })],
      ['\x1b[102;6u', key('f', { ctrl: true, shift: true })],
    ] as const;
    for (const [data, expected] of cases) {
      assert.deepEqual(decode(data), expected, JSON.stringify(data));
    }
  });

  test('characters are text, whichever protocol sends them', () => {
    const decode = createDecoder();
    for (const [data, expected] of [
      ['a', 'a'],
      [' ', ' '],
      ['ы', 'ы'],
      ['\x1b[1099u', 'ы'],
      ['中', '中'],
    ] as const) {
      assert.deepEqual(decode(data), text(expected), JSON.stringify(data));
    }
  });

  test('a character split in two halves arrives whole', () => {
    const decode = createDecoder();
    const [high = '', low = ''] = '🚀'.split('');
    assert.equal(decode(high), undefined);
    assert.deepEqual(decode(low), text('🚀'));
    assert.deepEqual(decode('a'), text('a'));
  });

  test('a first half without its second one does not corrupt the next input', () => {
    const decode = createDecoder();
    const [high = ''] = '🚀'.split('');
    decode(high);
    assert.deepEqual(decode('a'), text('a'));
    decode(high);
    assert.deepEqual(decode('\x03'), key('c', { ctrl: true }));
  });

  test('pasted line breaks and control characters become spaces, with the lines kept aside', () => {
    const decode = createDecoder();
    assert.deepEqual(decode('\x1b[200~rm a\r\nrm b\x1b\x1b[201~'), {
      ...text('rm a rm b '),
      pasted: true,
      original: 'rm a\nrm b',
    });
    assert.deepEqual(decode('\x1b[200~\tif\r\t\tx\x1b[201~'), {
      ...text(' if x'),
      pasted: true,
      original: '\tif\n\t\tx',
    });
    assert.deepEqual(decode('\x1b[200~plain\x1b[201~'), { ...text('plain'), pasted: true });
    assert.equal(decode('\x1b[200~\x1b[201~'), undefined);
  });

  test('unknown sequences are dropped', () => {
    assert.equal(createDecoder()('\x1b[999z'), undefined);
  });
});
