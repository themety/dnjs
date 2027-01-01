// The reading of a text in slices, and the languages it can be read as.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { setTimeout } from 'node:timers/promises';
import { parser } from '@lezer/javascript';
import { languageOf } from '../languages.ts';
import { createHighlightedText } from '../text.ts';

function wholeLines(from: number, count: number) {
  return Array.from({ length: count }, (_, i) => ({
    line: from + i,
    from: 0,
    to: Infinity,
  }));
}

function part(from: number, to: number) {
  return {
    line: 0,
    from,
    to,
  };
}

/** Grammars are loaded, and texts read, in turns of their own. */
async function until(done: () => boolean) {
  for (let wait = 0; !done(); wait++) {
    assert.ok(wait < 500, 'it did not happen');
    await setTimeout(5);
  }
}

/** A parser whose reading takes until `open` lets it finish. */
function gated() {
  let shut = false;
  const script = parser.configure({ dialect: 'ts' });
  return {
    shut: (value: boolean) => void (shut = value),
    startParse: (...input: Parameters<typeof script.startParse>) => {
      const real = script.startParse(...input);
      return {
        get parsedPos() {
          return real.parsedPos;
        },
        get stoppedAt() {
          return real.stoppedAt;
        },
        stopAt: (at: number) => real.stopAt(at),
        advance: () => (shut ? null : real.advance()),
      };
    },
  };
}

describe('a highlighted text', () => {
  test('keeps the colors before and after an edit while it reads on', async () => {
    const slow = gated();
    let changes = 0;
    const text = createHighlightedText(
      ['// a\n', 'let b;\n', '// c\n'],
      async () => slow,
      () => changes++,
      (error) => assert.fail(String(error)),
    );
    const kinds = () => text.tokens(wholeLines(0, 4)).map((line) => line[0]?.kind);
    await until(() => changes === 1);
    assert.deepEqual(kinds(), ['comment', 'keyword', 'comment', undefined]);
    slow.shut(true);
    text.replace(1, 1, ['let b = 1;\n', 'x;\n']);
    assert.deepEqual(kinds(), ['comment', undefined, undefined, 'comment']);
    assert.equal(changes, 1);
    slow.shut(false);
    await until(() => changes === 2);
    assert.deepEqual(kinds(), ['comment', 'keyword', 'symbol', 'comment']);
    text.close();
  });

  test('cuts a comment over several lines at their ends', async () => {
    let changes = 0;
    const text = createHighlightedText(
      ['a; /* one\r\n', '\r\n', 'two */ 1;\n'],
      async () => parser,
      () => changes++,
      (error) => assert.fail(String(error)),
    );
    await until(() => changes === 1);
    assert.deepEqual(
      text.tokens(wholeLines(1, 3)).map((line) => line.map(({ from, to, kind }) => [from, to, kind])),
      [
        [[0, 2, 'comment']],
        [
          [0, 6, 'comment'],
          [7, 8, 'number'],
          [8, 9, 'symbol'],
        ],
        [],
      ],
    );
    text.close();
  });

  test('tells of the asked parts of a line only, near ones and far apart', async () => {
    let changes = 0;
    const text = createHighlightedText(
      [`x = [${'1,'.repeat(5000)}2];\n`],
      async () => parser,
      () => changes++,
      (error) => assert.fail(String(error)),
    );
    await until(() => changes > 0);
    assert.deepEqual(
      text.tokens([part(5, 7), part(8, 9), part(9005, 9006)]).map((row) => row.map(({ from, kind }) => [from, kind])),
      [
        [
          [5, 'number'],
          [6, 'symbol'],
        ],
        [[8, 'symbol']],
        [[9005, 'number']],
      ],
    );
    text.close();
  });

  test('stops reading when closed, and tells of a parser that fails', async () => {
    const slow = gated();
    slow.shut(true);
    let changes = 0;
    const text = createHighlightedText(
      ['let a;\n'],
      async () => slow,
      () => changes++,
      (error) => assert.fail(String(error)),
    );
    await setTimeout(30);
    text.close();
    slow.shut(false);
    await setTimeout(30);
    assert.equal(changes, 0);

    const failures: unknown[] = [];
    createHighlightedText(
      ['a'],
      async () => ({
        startParse: () => {
          throw new Error('broken');
        },
      }),
      () => {},
      (error) => failures.push(error),
    );
    await until(() => failures.length === 1);
  });

  test('knows a language for every extension it names', async () => {
    const names =
      'js mjs cjs jsx ts mts cts tsx json py pyw c h cc cpp cxx hh hpp rs go java css html htm xml svg xsd xsl yaml yml md markdown';
    for (const extension of names.split(' ')) {
      const load = languageOf(`a.${extension.toUpperCase()}`);
      assert.ok(load, extension);
      const parsed = (await load()).parse('a');
      assert.equal(parsed.length, 1, extension);
    }
    assert.equal(languageOf('js'), undefined);
    assert.equal(languageOf('a.txt'), undefined);
  });
});
