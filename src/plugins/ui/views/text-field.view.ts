// A line of text being edited, and how it looks.
import type { Style } from 'dnjs-app/plugins/pi-terminal/contract';
import type { LineEditor, Theme } from '../contract.ts';
import { graphemes, widthOf } from '../surface.ts';

export interface LineLook {
  /** Columns left free on either side of the text. */
  readonly padding: number;
  readonly style: Style;
}

/** Columns of the line left free on either side of its text. */
export const INPUT_PADDING = 1;

const segmenter = new Intl.Segmenter();

/** A given value starts selected: typing replaces it, moving the cursor keeps it. */
export function createTextField(
  initial: string,
  theme: Theme,
  measure: (grapheme: string) => number,
  { padding, style }: LineLook = { padding: INPUT_PADDING, style: theme.input },
): LineEditor {
  let value = initial;
  /** In code units, as `value` is counted. */
  let cursor = initial.length;
  let selected = initial !== '';
  /** The first shown character. */
  let first = 0;

  /** Where the characters of `value` begin, and where it ends. */
  const boundaries = () => [...Array.from(segmenter.segment(value), ({ index }) => index), value.length];
  /** How many characters are left of the cursor. */
  const position = (bounds: readonly number[]) => bounds.filter((bound) => bound < cursor).length;
  /** What the characters are shown as, and the columns each takes. */
  const characters = () =>
    Array.from(segmenter.segment(value), ({ segment }) => ({
      shown: graphemes(segment).join(''),
      width: widthOf(segment, measure),
    }));
  const replace = (from: number, to: number, text: string) => {
    value = value.slice(0, from) + text + value.slice(to);
    cursor = from + text.length;
  };
  const dropSelection = () => {
    if (selected) {
      replace(0, value.length, '');
      selected = false;
    }
  };

  return {
    get value() {
      return value;
    },
    insert(text) {
      dropSelection();
      replace(cursor, cursor, text);
    },
    set(next) {
      selected = false;
      value = next;
      cursor = next.length;
    },
    press(key) {
      if ((key === 'backspace' || key === 'delete') && selected) {
        dropSelection();
        return true;
      }
      const bounds = boundaries();
      const at = position(bounds);
      if (key === 'backspace') {
        replace(bounds[at - 1] ?? 0, cursor, '');
      } else if (key === 'delete') {
        replace(cursor, bounds.find((bound) => bound > cursor) ?? cursor, '');
      } else if (key === 'left' || key === 'right' || key === 'home' || key === 'end') {
        selected = false;
        const to = {
          left: bounds[at - 1] ?? 0,
          right: bounds.find((bound) => bound > cursor) ?? cursor,
          home: 0,
          end: value.length,
        };
        cursor = to[key];
      } else {
        return false;
      }
      return true;
    },
    draw(surface, focused) {
      const line = surface.region(padding, 0, surface.width - padding * 2, 1);
      const all = characters();
      const at = position(boundaries());
      const columns = (from: number, to: number) => all.slice(from, to).reduce((sum, { width }) => sum + width, 0);
      // The cursor needs a column of its own, and no room is left unused while something is hidden.
      first = Math.min(first, at);
      while (first < at && columns(first, at) >= line.width) {
        first++;
      }
      while (first > 0 && columns(first - 1, all.length) < line.width) {
        first--;
      }
      const shown = all.slice(first).map((character) => character.shown);
      surface.fill(0, 0, surface.width, 1, style);
      line.text(0, 0, shown.join(''), selected ? theme.inputSelected : style);
      if (focused) {
        line.cursor(columns(first, at), 0);
      }
    },
    pointer(event) {
      if (event.type !== 'click' || event.button !== 'left') {
        return false;
      }
      selected = false;
      let x = 0;
      let at = first;
      for (const { width } of characters().slice(first)) {
        x += width;
        if (x > event.x - padding) {
          break;
        }
        at++;
      }
      cursor = boundaries()[at] ?? value.length;
      return true;
    },
  };
}
