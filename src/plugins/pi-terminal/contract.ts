// The terminal as the rest of the application sees it. No types of a TUI library here.

/** `#rrggbb`; a terminal without truecolor shows the nearest of 256 colors. */
export type Color = `#${string}`;

export interface Style {
  readonly fg?: Color;
  readonly bg?: Color;
  readonly bold?: boolean;
  readonly inverse?: boolean;
}

export interface Cell {
  /** One grapheme cluster; `''` marks the second column of a wide one. */
  readonly char: string;
  readonly style: Style;
}

export interface Size {
  readonly columns: number;
  readonly rows: number;
}

export interface Position {
  readonly x: number;
  readonly y: number;
}

export interface Frame extends Size {
  /** `columns * rows` cells, row by row. */
  readonly cells: readonly Cell[];
  /** Where the hardware cursor is shown; hidden when absent. */
  readonly cursor?: Position;
}

export interface Modifiers {
  readonly ctrl: boolean;
  readonly alt: boolean;
  readonly shift: boolean;
}

export type InputEvent =
  /** A key that types nothing: `up`, `pageUp`, `f5`, `enter`, `escape`, or a letter with Ctrl or Alt. */
  | ({ readonly type: 'key'; readonly key: string } & Modifiers)
  /**
   * Typed or pasted characters; `text` never contains control characters. A paste that did has spaces for
   * them there, and `original` holds it with line breaks as `\n` and with its tabs, for what takes several lines.
   */
  | { readonly type: 'text'; readonly text: string; readonly pasted?: boolean; readonly original?: string }
  | ({ readonly type: 'click'; readonly button: 'left' | 'middle' | 'right'; readonly clicks: number } & Position)
  | ({ readonly type: 'wheel'; readonly delta: -1 | 1 } & Position)
  /** Sent after the start with the initial size, then on every change. */
  | ({ readonly type: 'resize' } & Size);

/** What the `terminal` service offers to other plugins. */
export interface Terminal {
  readonly size: Size;
  /** Columns one grapheme cluster takes on screen. */
  measure(grapheme: string): number;
  /** Draws the screen, or while the console shows, the first row of `frame` as its last line. */
  draw(frame: Frame): void;
  /** Leaves the screen for the console, as the programs run before have left it. Input still arrives. */
  hide(): Promise<void>;
  /** Back from the console to the screen. */
  show(): Promise<void>;
  /** Writes a line into the console above its last one, for good; only while the console shows. */
  print(text: string): void;
  /** Gives the terminal to a child process. */
  suspend(): Promise<void>;
  /** Takes the terminal back, after a pending `suspend` has finished, to the screen or the console it was. */
  resume(): Promise<void>;
}

/** What an implementation provides to its terminal plugin. */
export interface TerminalBackend extends Terminal {
  start(listener: (event: InputEvent) => void): void;
  /** Restores the terminal. Safe to call twice and while suspended. */
  stop(): Promise<void>;
}

/** One application event per input type: `terminal.key`, `terminal.resize` and so on. */
type TerminalEvents = { [E in InputEvent as `terminal.${E['type']}`]: E };

declare module 'dnjs-app/app' {
  interface BuiltinServices {
    terminal: Terminal;
  }
  interface Events extends TerminalEvents {}
}
