// Frames to the lines pi-tui writes.
import {
  backgroundAnsi,
  CURSOR_MARKER,
  foregroundAnsi,
  parseColor,
  type TerminalColorMode,
} from '@earendil-works/pi-tui';
import type { Frame, Style } from './contract.ts';

const RESET = '\x1b[0m';

export function toLines(frame: Frame, mode: TerminalColorMode): string[] {
  return Array.from({ length: frame.rows }, (_, y) => {
    const cells = frame.cells.slice(y * frame.columns, (y + 1) * frame.columns);
    const line = cells.map((cell, x) => {
      const previous = cells[x - 1]?.style;
      const style = previous && sameStyle(previous, cell.style) ? '' : sgr(cell.style, mode);
      const cursor = frame.cursor?.x === x && frame.cursor.y === y ? CURSOR_MARKER : '';
      // The last line of defence: a control character from a file name must not reach the terminal.
      return style + cursor + cell.char.replace(/\p{Cc}/gu, '?');
    });
    return line.join('') + RESET;
  });
}

/** By value: a producer may create a style object per cell. */
function sameStyle(a: Style, b: Style): boolean {
  return a === b || (a.fg === b.fg && a.bg === b.bg && a.bold === b.bold && a.inverse === b.inverse);
}

function sgr({ fg, bg, bold, inverse }: Style, mode: TerminalColorMode): string {
  return [
    RESET,
    bold ? '\x1b[1m' : '',
    inverse ? '\x1b[7m' : '',
    fg ? foregroundAnsi(parseColor(fg), mode) : '',
    bg ? backgroundAnsi(parseColor(bg), mode) : '',
  ].join('');
}
