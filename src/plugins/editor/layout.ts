// Where the characters of a line stand on screen: tabs and wide ones take more than a column.

const TAB = 8;
/** One column for each code unit, as most lines of code are. */
const PLAIN = /^[\x20-\x7e]*$/;

const segmenter = new Intl.Segmenter();

/** From `from` to `to` in the code units of a line. */
export interface Range {
  readonly from: number;
  readonly to: number;
}

export interface Layout {
  /** The column where the character at `index` begins. */
  columnOf(text: string, index: number): number;
  /** Where the character that takes `column` begins; the end of the line past its last one. */
  indexAt(text: string, column: number): number;
  /** The line with tabs as spaces, at least up to column `to`. */
  expand(text: string, to: number): string;
  /** Where `parts` of the line, in order and apart, are in what `expand` gives. */
  expanded<T extends Range>(text: string, parts: readonly T[]): readonly T[];
}

/** `measure` tells the columns of one character. */
export function createLayout(measure: (character: string) => number): Layout {
  function* characters(text: string) {
    let column = 0;
    for (const { segment, index } of segmenter.segment(text)) {
      const width = segment === '\t' ? TAB - (column % TAB) : measure(segment);
      yield {
        segment,
        index,
        column,
        width,
      };
      column += width;
    }
  }

  return {
    columnOf(text, index) {
      if (PLAIN.test(text)) {
        return index;
      }
      let end = 0;
      for (const character of characters(text)) {
        if (character.index >= index) {
          return character.column;
        }
        end = character.column + character.width;
      }
      return end;
    },
    indexAt(text, column) {
      if (PLAIN.test(text)) {
        return Math.min(column, text.length);
      }
      for (const character of characters(text)) {
        if (character.column + character.width > column) {
          return character.index;
        }
      }
      return text.length;
    },
    expand(text, to) {
      if (PLAIN.test(text)) {
        return text.slice(0, to);
      }
      let shown = '';
      for (const { segment, column, width } of characters(text)) {
        if (column >= to) {
          break;
        }
        shown += segment === '\t' ? ' '.repeat(width) : segment;
      }
      return shown;
    },
    expanded(text, parts) {
      if (!parts.length || !text.includes('\t')) {
        return parts;
      }
      /** The tabs, and how much each of them adds. */
      const tabs: { index: number; extra: number }[] = [];
      // Not past the last part: the line may be very long.
      const end = parts.at(-1)?.to ?? 0;
      for (const { segment, index, width } of characters(text)) {
        if (index >= end) {
          break;
        }
        if (segment === '\t') {
          tabs.push({ index, extra: width - 1 });
        }
      }
      let next = 0;
      let added = 0;
      /** For positions that only grow. */
      const at = (index: number) => {
        for (let tab = tabs[next]; tab && tab.index < index; tab = tabs[++next]) {
          added += tab.extra;
        }
        return index + added;
      };
      return parts.map((part) => {
        const from = at(part.from);
        return {
          ...part,
          from,
          to: at(part.to),
        };
      });
    },
  };
}
