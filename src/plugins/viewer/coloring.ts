// The colors of the shown lines. The pager reads only what is near; a language needs the whole text, read
// beside it, and a line is found in that by the byte it begins at.
import type { HighlightedText, Token } from 'dnjs-app/plugins/highlighting/contract';
import { expandedIndexes, type Source } from './pager.ts';

/** A larger file is shown without colors: the limit of the editor, which holds its text whole too. */
export const MAX_SIZE = 4 * 1024 * 1024;

export interface Coloring {
  /**
   * The highlighted parts of each shown line, where they are once its tabs are expanded, as far as
   * `columns` of it at least: the rest is not in the window.
   */
  tokens(sources: readonly Source[], columns: number): readonly (readonly Token[])[];
  close(): void;
}

const decoder = new TextDecoder();

/** `open` is given the lines of the file; `undefined` if it does not highlight them. */
export function createColoring(
  bytes: Uint8Array,
  open: (lines: readonly string[]) => HighlightedText | undefined,
): Coloring | undefined {
  const lines = decoder.decode(bytes).split(/(?<=\n)/);
  const highlighted = open(lines);
  if (!highlighted) {
    return undefined;
  }
  /** The byte each line begins at. */
  const starts = [0];
  for (let at = bytes.indexOf(10); at !== -1; at = bytes.indexOf(10, at + 1)) {
    starts.push(at + 1);
  }
  /** The column of each byte within a line that a piece was found to begin at. */
  const columns = new Map<number, number>();
  const lineOf = (position: number) => {
    let low = 0;
    let high = starts.length - 1;
    while (low < high) {
      const middle = (low + high + 1) >> 1;
      if ((starts[middle] ?? 0) <= position) {
        low = middle;
      } else {
        high = middle - 1;
      }
    }
    return low;
  };

  /** Where each shown piece is: a long line is shown in several. */
  const places = (sources: readonly Source[]) => {
    let before: { line: number; column: number; start: number } | undefined;
    return sources.map(({ start, text }) => {
      const line = lineOf(start);
      const begins = starts[line] ?? 0;
      let column = start === begins ? 0 : columns.get(start);
      if (column === undefined) {
        // Counted on from the piece above, not to decode a long line from its start again.
        const from = before?.line === line ? before : { column: 0, start: begins };
        column = from.column + decoder.decode(bytes.subarray(from.start, start)).length;
        columns.set(start, column);
      }
      before = {
        line,
        column,
        start,
      };
      return {
        line,
        column,
        text,
      };
    });
  };

  return {
    tokens(sources, width) {
      const shown = places(sources);
      const tokens = highlighted.tokens(
        shown.map(({ line, column, text }) => ({
          line,
          from: column,
          // Expanding tabs only moves a character further on.
          to: column + Math.min(text.length, width),
        })),
      );
      return shown.map(({ line, column, text }, row) => {
        const found = tokens[row] ?? [];
        // The file may have changed since it was read whole.
        if (!found.length || !lines[line]?.startsWith(text, column)) {
          return [];
        }
        const indexes = text.includes('\t') ? expandedIndexes(text) : undefined;
        const at = (position: number) => indexes?.[position - column] ?? position - column;
        return found.map(({ from, to, kind }) => ({
          from: at(from),
          to: at(to),
          kind,
        }));
      });
    },
    close: () => highlighted.close(),
  };
}
