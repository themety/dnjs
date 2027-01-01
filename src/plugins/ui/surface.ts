// Drawing into the cells of one frame.
import type { Cell, Frame, Position, Style } from 'dnjs-app/plugins/pi-terminal/contract';
import type { Part, Surface } from './contract.ts';

export interface Canvas {
  readonly surface: Surface;
  readonly frame: () => Frame;
  /** Takes the cursor away, for what is drawn over whoever showed it. */
  readonly hideCursor: () => void;
}

type Measure = (grapheme: string) => number;

interface Area {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

const segmenter = new Intl.Segmenter();
/**
 * Control characters, and the invisible ones that reorder or hide text: a name must not look like another.
 * The joiners stay, emoji and several scripts need them.
 */
const HIDDEN = /[\p{Cc}\u061c\u200b\u200e\u200f\u202a-\u202e\u2060\u2066-\u2069\ufeff]/gu;

export function createCanvas(columns: number, rows: number, background: Style, measure: Measure): Canvas {
  const cells: Cell[] = Array.from({ length: columns * rows }, () => ({ char: ' ', style: background }));
  let cursor: Position | undefined;

  /** Writes one character `width` columns wide, clearing what is left of a wide one it cuts in half. */
  const put = (x: number, y: number, char: string, width: number, style: Style) => {
    const at = y * columns + x;
    const before = cells[at];
    if (before?.char === '' && x > 0) {
      cells[at - 1] = { char: ' ', style: cells[at - 1]?.style ?? background };
    }
    if (x + width < columns && cells[at + width]?.char === '') {
      cells[at + width] = { char: ' ', style: cells[at + width]?.style ?? background };
    }
    cells[at] = { char, style };
    for (let i = 1; i < width; i++) {
      cells[at + i] = { char: '', style };
    }
  };

  const surfaceOf = (area: Area): Surface => {
    const inside = (x: number, y: number) => x >= 0 && y >= 0 && x < area.width && y < area.height;

    const fill = (x: number, y: number, width: number, height: number, style: Style, value = ' ') => {
      const char = measure(value) === 1 ? value : ' ';
      for (let row = Math.max(y, 0); row < Math.min(y + height, area.height); row++) {
        for (let column = Math.max(x, 0); column < Math.min(x + width, area.width); column++) {
          put(area.x + column, area.y + row, char, 1, style);
        }
      }
    };

    const restyle = (x: number, y: number, width: number, height: number, style: Style) => {
      for (let row = Math.max(y, 0); row < Math.min(y + height, area.height); row++) {
        const start = (area.y + row) * columns;
        let from = area.x + Math.max(x, 0);
        let to = area.x + Math.min(x + width, area.width);
        if (from >= to) {
          continue;
        }
        // Both columns of a wide character look the same.
        while (cells[start + from]?.char === '' && from > 0) {
          from--;
        }
        while (to < columns && cells[start + to]?.char === '') {
          to++;
        }
        for (let at = start + from; at < start + to; at++) {
          cells[at] = { char: cells[at]?.char ?? ' ', style };
        }
      }
    };

    const text = (x: number, y: number, value: string, base: Style, parts: readonly Part[] = []) => {
      let column = x;
      let index = 0;
      let next = 0;
      // What is shown in place of a character is as long as it, so the parts still fit.
      for (const grapheme of graphemes(value)) {
        while ((parts[next]?.to ?? Infinity) <= index) {
          next++;
        }
        const part = parts[next];
        const style = part && part.from <= index ? part.style : base;
        index += grapheme.length;
        const width = measure(grapheme);
        if (width === 0) {
          continue;
        }
        if (inside(column, y) && column + width <= area.width) {
          put(area.x + column, area.y + y, grapheme, width, style);
        } else {
          // Half of a wide character cannot be shown.
          fill(column, y, width, 1, style);
        }
        column += width;
      }
    };

    return {
      origin: { x: area.x, y: area.y },
      width: area.width,
      height: area.height,
      text,
      fill,
      restyle,
      frame(x, y, width, height, style) {
        if (width < 2 || height < 2) {
          return;
        }
        const line = '═'.repeat(width - 2);
        text(x, y, `╔${line}╗`, style);
        text(x, y + height - 1, `╚${line}╝`, style);
        for (let row = y + 1; row < y + height - 1; row++) {
          text(x, row, '║', style);
          text(x + width - 1, row, '║', style);
        }
      },
      region(x, y, width, height) {
        const left = Math.min(Math.max(x, 0), area.width);
        const top = Math.min(Math.max(y, 0), area.height);
        return surfaceOf({
          x: area.x + left,
          y: area.y + top,
          width: Math.max(0, Math.min(x + width, area.width) - left),
          height: Math.max(0, Math.min(y + height, area.height) - top),
        });
      },
      cursor(x, y) {
        if (inside(x, y)) {
          cursor = { x: area.x + x, y: area.y + y };
        }
      },
    };
  };

  return {
    hideCursor() {
      cursor = undefined;
    },
    surface: surfaceOf({
      x: 0,
      y: 0,
      width: columns,
      height: rows,
    }),
    frame: () => ({
      columns,
      rows,
      cells,
      ...(cursor && { cursor }),
    }),
  };
}

/** What a text is shown as: characters without a picture would shift everything after them. */
export function graphemes(text: string): string[] {
  const shown = text.replace(HIDDEN, '·').replace(/\p{Surrogate}/gu, '\ufffd');
  return Array.from(segmenter.segment(shown), ({ segment }) => segment);
}

/** Columns a text takes when a surface writes it. */
export function widthOf(text: string, measure: Measure): number {
  return graphemes(text).reduce((width, grapheme) => width + measure(grapheme), 0);
}
