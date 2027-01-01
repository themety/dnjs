// The text a parser reads, kept as its lines, so that an edit copies none of the others.
import type { ChangedRange, Input } from '@lezer/common';

export interface Document extends Input {
  /** Where line `at` begins; the end of the text for a line that is not there. */
  start(at: number): number;
  /** `removed` lines from `at` on give way to `inserted`; returns where that is in the text. */
  replace(at: number, removed: number, inserted: readonly string[]): ChangedRange;
}

/** `lines` have their line breaks. */
export function createDocument(lines: readonly string[]): Document {
  let texts = [...lines];
  /** Where each line begins, and after them the length of the text. */
  const starts = [0];
  const measureFrom = (at: number) => {
    starts.length = at + 1;
    for (let i = at; i < texts.length; i++) {
      starts.push((starts[i] ?? 0) + (texts[i]?.length ?? 0));
    }
  };
  measureFrom(0);
  const start = (at: number) => starts[Math.min(at, texts.length)] ?? 0;

  /** The line that holds the code unit at `position`, or the last one. */
  const lineOf = (position: number) => {
    let low = 0;
    let high = texts.length - 1;
    while (low < high) {
      const middle = (low + high + 1) >> 1;
      if (start(middle) <= position) {
        low = middle;
      } else {
        high = middle - 1;
      }
    }
    return low;
  };

  const chunk = (from: number) => {
    const at = lineOf(from);
    return texts[at]?.slice(from - start(at)) ?? '';
  };

  return {
    get length() {
      return start(texts.length);
    },
    lineChunks: false,
    chunk,
    read(from, to) {
      let read = '';
      while (from + read.length < to) {
        const next = chunk(from + read.length);
        if (!next) {
          break;
        }
        read += next;
      }
      return read.slice(0, to - from);
    },
    start,
    replace(at, removed, inserted) {
      const from = start(at);
      const toA = start(at + removed);
      if (removed === inserted.length) {
        for (const [i, text] of inserted.entries()) {
          texts[at + i] = text;
        }
      } else {
        // Not `splice`, which takes its lines as arguments: a paste can be longer than the stack.
        texts = texts.slice(0, at).concat(inserted, texts.slice(at + removed));
      }
      measureFrom(at);
      return {
        fromA: from,
        toA,
        fromB: from,
        toB: start(at + inserted.length),
      };
    },
  };
}
