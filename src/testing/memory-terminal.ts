// A terminal without a terminal: frames are kept, input is sent by the test.
import type { Frame, InputEvent, Size, TerminalBackend } from 'dnjs-app/plugins/pi-terminal/contract';
import { measure } from '../plugins/pi-terminal/measure.ts';

export interface MemoryTerminal extends TerminalBackend {
  /** `hidden`: the console shows. */
  readonly state: 'stopped' | 'running' | 'hidden' | 'suspended';
  /** The lines written into the console. */
  readonly printed: readonly string[];
  /** The text of the last drawn frame, one string per row. */
  screen(): string[];
  /** The last drawn frame, for what `screen` leaves out: colors and the cursor. */
  readonly frame: Frame | undefined;
  send(event: InputEvent): void;
  resize(size: Size): void;
}

export function createMemoryTerminal(initial: Size = { columns: 80, rows: 24 }): MemoryTerminal {
  let size = initial;
  let reported: Size | undefined;
  let state: MemoryTerminal['state'] = 'stopped';
  /** What a resume goes back to. */
  let place: 'running' | 'hidden' = 'running';
  const printed: string[] = [];
  let listener: ((event: InputEvent) => void) | undefined;
  let frame: Frame | undefined;

  const announce = () => {
    const taken = state === 'running' || state === 'hidden';
    if (taken && (size.columns !== reported?.columns || size.rows !== reported.rows)) {
      reported = size;
      listener?.({ type: 'resize', ...size });
    }
  };

  return {
    get size() {
      return size;
    },
    get state() {
      return state;
    },
    get frame() {
      return frame;
    },
    printed,
    measure,
    draw: (next) => {
      frame = next;
    },
    async hide() {
      place = 'hidden';
      if (state === 'running') {
        state = 'hidden';
      }
    },
    async show() {
      place = 'running';
      if (state === 'hidden') {
        state = 'running';
      }
    },
    print(text) {
      if (state === 'hidden') {
        printed.push(text);
      }
    },
    start(next) {
      listener = next;
      state = 'running';
      announce();
    },
    async stop() {
      state = 'stopped';
    },
    async suspend() {
      if (state === 'running' || state === 'hidden') {
        state = 'suspended';
      }
    },
    async resume() {
      if (state === 'suspended') {
        state = place;
        announce();
      }
    },
    screen() {
      if (!frame) {
        return [];
      }
      const { cells, columns, rows } = frame;
      return Array.from({ length: rows }, (_, y) =>
        cells
          .slice(y * columns, (y + 1) * columns)
          .map((cell) => cell.char)
          .join(''),
      );
    },
    send(event) {
      if (state !== 'running' && state !== 'hidden') {
        throw new Error(`the terminal is ${state}, it receives no input`);
      }
      listener?.(event);
    },
    resize(next) {
      size = next;
      announce();
    },
  };
}
