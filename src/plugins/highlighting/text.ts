// One text being highlighted: the tree the parser makes of it, read a slice at a time and again after every
// edit, reusing what the edit left alone.
import { type Parser, type PartialParse, type Tree, TreeFragment } from '@lezer/common';
import { highlightTree, tagHighlighter, tags } from '@lezer/highlight';
import type { HighlightedText, Token, TokenKind } from './contract.ts';
import { createDocument } from './document.ts';

/** Slices closer than this, in code units, are walked over together: a walk costs more than what is between. */
const NEAR = 8192;
/** Milliseconds of reading at a time: most edits are done within one, so their colors come with the key. */
const SLICE = 20;

const KINDS: Readonly<Record<string, TokenKind>> = {
  comment: 'comment',
  string: 'string',
  number: 'number',
  keyword: 'keyword',
  symbol: 'symbol',
};

const HIGHLIGHTER = tagHighlighter([
  { tag: [tags.comment, tags.documentMeta], class: 'comment' },
  { tag: [tags.string, tags.regexp, tags.escape, tags.character, tags.monospace], class: 'string' },
  { tag: [tags.number, tags.bool, tags.url], class: 'number' },
  { tag: [tags.keyword, tags.tagName, tags.heading], class: 'keyword' },
  { tag: [tags.punctuation, tags.operator, tags.processingInstruction], class: 'symbol' },
]);

/** Where the text is not what the tree was read from: `from` to `to` now, `delta` longer than it was. */
interface Edited {
  readonly from: number;
  readonly to: number;
  readonly delta: number;
}

/** `load` gets the parser; `failed` is told of what stops the highlighting. */
export function createHighlightedText(
  lines: readonly string[],
  load: () => Promise<Pick<Parser, 'startParse'>>,
  changed: () => void,
  failed: (error: unknown) => void,
): HighlightedText {
  const document = createDocument(lines);
  let parser: Pick<Parser, 'startParse'> | undefined;
  /** The last tree that was read whole. */
  let tree: Tree | undefined;
  let fragments: readonly TreeFragment[] = [];
  let parsing: PartialParse | undefined;
  let waiting: NodeJS.Immediate | undefined;
  let edited: Edited | undefined;
  let closed = false;

  const stop = () => {
    clearImmediate(waiting);
    parsing = undefined;
  };

  const close = () => {
    stop();
    closed = true;
    tree = undefined;
  };

  /** Reads for a slice of time, and goes on later; `true` when the tree is whole. */
  const advance = (): boolean => {
    const current = parsing;
    if (!current) {
      return false;
    }
    const until = performance.now() + SLICE;
    try {
      do {
        const done = current.advance();
        if (done) {
          parsing = undefined;
          tree = done;
          fragments = TreeFragment.addTree(done, fragments);
          edited = undefined;
          return true;
        }
      } while (performance.now() < until);
    } catch (error) {
      // Thrown outside of any handler, it would end the application.
      close();
      failed(error);
      return false;
    }
    waiting = setImmediate(() => {
      if (advance()) {
        changed();
      }
    });
    return false;
  };

  /** `true` when the tree is whole already. */
  const read = () => {
    stop();
    if (!parser) {
      return false;
    }
    parsing = parser.startParse(document, fragments);
    return advance();
  };

  void load()
    .then((loaded) => {
      if (!closed) {
        parser = loaded;
        if (read()) {
          changed();
        }
      }
    })
    .catch(failed);

  return {
    tokens(slices) {
      const rows = slices.map((): Token[] => []);
      if (!tree) {
        return rows;
      }
      /** Each slice in the text, and how much further on it is than in the tree; none where it was edited. */
      const ranges = slices.map(({ line, from, to }) => {
        const offset = document.start(line);
        const next = document.start(line + 1);
        const range = {
          offset,
          begin: Math.min(offset + from, next),
          end: Math.min(offset + to, next),
        };
        // Until the new tree is whole, the old one still tells of what is before and after the edit.
        let shift: number | undefined = 0;
        if (edited && range.end > edited.from) {
          shift = range.begin >= edited.to ? edited.delta : undefined;
        }
        return { ...range, shift };
      });

      for (let first = 0, end = 1; first < ranges.length; first = end++) {
        const { begin, shift } = ranges[first] ?? {};
        // What is near goes in one walk of the tree.
        while (
          end < ranges.length &&
          ranges[end]?.shift === shift &&
          (ranges[end]?.begin ?? 0) - (ranges[end - 1]?.end ?? 0) < NEAR
        ) {
          end++;
        }
        const last = ranges[end - 1]?.end;
        if (begin !== undefined && last !== undefined && shift !== undefined && begin < last) {
          collect(tree, ranges.slice(first, end), rows.slice(first, end), shift);
        }
      }
      return rows;
    },
    replace(at, removed, inserted) {
      if (closed) {
        return;
      }
      const change = document.replace(at, removed, inserted);
      fragments = TreeFragment.applyChanges(fragments, [change]);
      const grown = change.toB - change.toA;
      edited = edited
        ? {
            from: Math.min(edited.from, change.fromB),
            to: Math.max(edited.to > change.toA ? edited.to + grown : change.toB, change.toB),
            delta: edited.delta + grown,
          }
        : {
            from: change.fromB,
            to: change.toB,
            delta: grown,
          };
      read();
    },
    close,
  };
}

/** A part of the text: from `begin` to `end`, in a line that begins at `offset`. */
interface Range {
  readonly offset: number;
  readonly begin: number;
  readonly end: number;
}

/** Puts the tokens of `ranges`, in order, into their `rows`. The text is `shift` further on than in the tree. */
function collect(tree: Tree, ranges: readonly Range[], rows: readonly Token[][], shift: number): void {
  let first = 0;
  highlightTree(
    tree,
    HIGHLIGHTER,
    (from, to, classes) => {
      const kind = KINDS[classes];
      if (!kind) {
        return;
      }
      const [a, b] = [from + shift, to + shift];
      while ((ranges[first]?.end ?? Infinity) <= a) {
        first++;
      }
      // A comment or a string may go over several lines.
      for (let at = first, range = ranges[at]; range && range.begin < b; range = ranges[++at]) {
        rows[at]?.push({
          from: Math.max(a, range.begin) - range.offset,
          to: Math.min(b, range.end) - range.offset,
          kind,
        });
      }
    },
    (ranges[0]?.begin ?? 0) - shift,
    (ranges.at(-1)?.end ?? 0) - shift,
  );
}
