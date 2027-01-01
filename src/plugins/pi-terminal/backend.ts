// TerminalBackend on top of pi-tui: its alternate screen, and its raw terminal for the console line.
import {
  type Component,
  getTerminalColorMode,
  isKeyRelease,
  KeybindingsManager,
  ProcessTerminal,
  setKeybindings,
  type Terminal as PiTerminal,
  TUI_KEYBINDINGS,
  TuiAltScreen,
  type TuiMouseEvent,
  type TuiMouseEventResult,
} from '@earendil-works/pi-tui';
import type { Frame, InputEvent, Size, TerminalBackend } from './contract.ts';
import { createDecoder } from './input.ts';
import { measure } from './measure.ts';
import { toLines } from './output.ts';

/** DECSCUSR: the blinking underline of DOS, and whatever cursor the terminal has by itself. */
const UNDERLINE_CURSOR = '\x1b[3 q';
const OWN_CURSOR = '\x1b[0 q';
/** Returns to the start of the console line and erases it. */
const CLEAR_LINE = '\r\x1b[K';
const SHOW_CURSOR = '\x1b[?25h';
const HIDE_CURSOR = '\x1b[?25l';

export function createPiBackend(terminal: PiTerminal = interactiveTerminal()): TerminalBackend {
  // pi-tui handles its search shortcut before the application sees it.
  setKeybindings(new KeybindingsManager(TUI_KEYBINDINGS, { 'tui.altScreen.search': [] }));
  const tui = new TuiAltScreen(terminal, true, undefined, { mouse: true });
  const colors = getTerminalColorMode();
  const decode = createDecoder();
  let listener: ((event: InputEvent) => void) | undefined;
  let lines: readonly string[] = [];
  /** What `draw` got while the console shows: its last line. */
  let consoleLine: Frame | undefined;
  let reported: Size | undefined;
  /** What the application shows when it has the terminal. */
  let place: 'screen' | 'console' = 'screen';
  /** Whether the terminal is ours now, and not a child process's or nobody's. */
  let held = false;
  let pending = Promise.resolve();

  const size = (): Size => ({ columns: terminal.columns, rows: terminal.rows });

  const announce = () => {
    const { columns, rows } = size();
    if (columns !== reported?.columns || rows !== reported.rows) {
      reported = { columns, rows };
      listener?.({
        type: 'resize',
        columns,
        rows,
      });
    }
  };

  // pi-tui pulls lines, the application pushes frames: a new size asks for a new frame first.
  const render = () => {
    announce();
    return lines;
  };

  const receive = (data: string) => {
    // The Kitty protocol also reports keys being let go. pi-tui keeps that from the screen, but not from the
    // console, where the release of Ctrl+O would bring the panels straight back.
    if (isKeyRelease(data)) {
      return;
    }
    // Two quick presses of Esc arrive as one sequence, which pi-tui reads as Ctrl+Alt+[.
    for (const sequence of data === '\x1b\x1b' ? ['\x1b', '\x1b'] : [data]) {
      const event = decode(sequence);
      if (event) {
        listener?.(event);
      }
    }
  };

  const root: Component & { capturesViewportInput: boolean } = {
    capturesViewportInput: true, // PgUp, PgDn, Home and End belong to the application
    render,
    invalidate: () => {},
    handleInput: receive,
    handleMouse: (event) => handleMouse(event, listener),
  };
  tui.setLayoutRoot(root);
  tui.setFocus(root);

  const writeConsoleLine = () => {
    if (!held || place !== 'console' || !consoleLine) {
      return;
    }
    const { cursor, columns, cells } = consoleLine;
    const [line = ''] = toLines(
      {
        columns,
        rows: 1,
        cells: cells.slice(0, columns),
      },
      colors,
    );
    // A move by no columns would move by one.
    const column = cursor?.x ? `\x1b[${cursor.x}C` : '';
    terminal.write(`${CLEAR_LINE}${line}\r${column}${cursor ? SHOW_CURSOR : HIDE_CURSOR}`);
  };

  const take = () => {
    held = true;
    if (place === 'screen') {
      tui.start();
    } else {
      terminal.start(receive, () => announce());
    }
    terminal.write(UNDERLINE_CURSOR);
  };

  const leave = async () => {
    if (!held) {
      return;
    }
    held = false;
    await terminal.drainInput();
    if (place === 'screen') {
      // Without preserveScreen, pi-tui copies the last frame into the console.
      tui.stop({ preserveScreen: true });
    } else {
      terminal.write(`${CLEAR_LINE}${SHOW_CURSOR}`);
      terminal.stop();
    }
    terminal.write(OWN_CURSOR);
  };

  /** One change of hands after the other: each waits for a drain that may still be going on. */
  const inTurn = (change: () => Promise<void>) => {
    const done = pending.then(change);
    pending = done.catch(() => {});
    return done;
  };

  const moveTo = (next: 'screen' | 'console') =>
    inTurn(async () => {
      if (place === next || !held) {
        return;
      }
      await leave();
      place = next;
      take();
      if (next === 'screen') {
        tui.requestRender(true);
      }
    });

  return {
    get size() {
      return size();
    },
    measure,
    draw(frame) {
      if (place === 'console') {
        consoleLine = frame;
        writeConsoleLine();
      } else {
        lines = toLines(frame, colors);
        tui.requestRender();
      }
    },
    start(next) {
      listener = next;
      take();
    },
    stop() {
      listener = undefined;
      return inTurn(leave);
    },
    suspend: () => inTurn(leave),
    resume: () =>
      inTurn(async () => {
        if (held || !listener) {
          return;
        }
        if (place === 'console') {
          // Fills a line: a program that did not end its last one keeps it, else nothing is seen.
          terminal.write(`${' '.repeat(terminal.columns)}\r`);
        }
        take();
        if (place === 'screen') {
          tui.requestRender(true);
        } else {
          announce();
        }
      }),
    hide: () => moveTo('console'),
    show: () => moveTo('screen'),
    print(text) {
      if (held && place === 'console') {
        terminal.write(`${CLEAR_LINE}${text.replace(/\p{Cc}/gu, '?')}\r\n`);
        writeConsoleLine();
      }
    },
  };
}

function interactiveTerminal(): ProcessTerminal {
  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    throw new Error('dnjs needs an interactive terminal');
  }
  return new ProcessTerminal();
}

function handleMouse(event: TuiMouseEvent, listener?: (event: InputEvent) => void): TuiMouseEventResult {
  const { type, button, screenX: x, screenY: y } = event;
  if (type === 'click' && button !== 'none') {
    listener?.({
      type,
      button,
      x,
      y,
      clicks: event.clickCount ?? 1,
    });
  } else if (type === 'wheel') {
    listener?.({
      type,
      delta: (event.wheelDelta ?? 0) < 0 ? -1 : 1,
      x,
      y,
    });
  }
  // Handling every event keeps pi-tui's own text selection off.
  return { handled: true, render: false };
}
