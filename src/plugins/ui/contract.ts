// What is on the screen: a tree of widgets, whose roots are the views plugins add. Only this plugin draws
// frames on the terminal.
import type { VoidCommand } from 'dnjs-app/app';
import type { InputOf } from 'dnjs-app/plugins/input/contract';
import type { Position, Style } from 'dnjs-app/plugins/pi-terminal/contract';

/** A part of a text in another style, from `from` to `to` in its code units. */
export interface Part {
  readonly from: number;
  readonly to: number;
  readonly style: Style;
}

/** A rectangle to draw into. Coordinates are relative to it, and everything outside it is cut off. */
export interface Surface {
  /** Where it is on the screen. */
  readonly origin: Position;
  readonly width: number;
  readonly height: number;
  /** `parts`, in order and apart, have styles of their own; a character takes the one it begins in. */
  readonly text: (x: number, y: number, text: string, style: Style, parts?: readonly Part[]) => void;
  readonly fill: (x: number, y: number, width: number, height: number, style: Style, char?: string) => void;
  /** Gives what is there another style. A wide character half in the rectangle changes as a whole. */
  readonly restyle: (x: number, y: number, width: number, height: number, style: Style) => void;
  /** A double-line border along the edges of the rectangle. */
  readonly frame: (x: number, y: number, width: number, height: number, style: Style) => void;
  /** A part of this surface. */
  readonly region: (x: number, y: number, width: number, height: number) => Surface;
  /** Shows the hardware cursor, for the place where typing goes. */
  readonly cursor: (x: number, y: number) => void;
}

/**
 * A part of the screen with a look and a behaviour of its own. It neither draws another widget nor handles
 * the pointer for one: a parent only says where its children are. `draw` and `layout` work from the current
 * state, add no views and ask for no frame.
 */
export interface Widget {
  /** Its own look. The children are drawn after it, over it. `focused`: typing goes to it. */
  draw?(surface: Surface, focused: boolean): void;
  /**
   * The children of a widget of this size, a later one over an earlier one. A child that keeps state is the
   * same object every time.
   */
  layout?(size: Pick<Surface, 'width' | 'height'>, focused: boolean): readonly Placement[];
  /**
   * A click or the wheel on it, counted from its top left corner; `true` takes it. The innermost widget under
   * the pointer is asked first, then its parents.
   */
  pointer?(event: InputOf<'click' | 'wheel'>): boolean;
  /** A click was taken by `child` or by something in it. */
  childPointed?(child: Widget): void;
}

/** A child and its rectangle in the parent; what is outside the parent is cut off. */
export interface Placement {
  readonly widget: Widget;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  /** Typing goes to this child; its own children inherit that unless they say otherwise. */
  readonly focused?: boolean;
}

/** A widget at the root of the tree. */
export interface View extends Widget {
  /**
   * `bottom` views take rows of their own above the function-key bar; `main` gets the rest. A `top` view lies
   * over the first rows of `main` and takes none from it; the wheel
   * goes past it. A `full` view covers all of them, up to the bar, and
   * hides whatever cursor is under it.
   */
  readonly area: 'top' | 'main' | 'bottom' | 'full';
  /** Rows of a `top` or `bottom` view. */
  readonly height?: number;
  /** The input context through which the pointer reaches the view and its children. */
  readonly context: string;
}

/** The colors of windows and lists; views use these and nothing else. */
export interface Theme {
  readonly desktop: Style;
  readonly frame: Style;
  readonly frameActive: Style;
  readonly title: Style;
  readonly titleActive: Style;
  readonly text: Style;
  readonly separator: Style;
  readonly marked: Style;
  /** A part of a program text, by what it is. */
  readonly comment: Style;
  readonly string: Style;
  readonly number: Style;
  readonly keyword: Style;
  readonly symbol: Style;
  /** A file in a panel, by what it is. */
  readonly directory: Style;
  readonly executable: Style;
  readonly archive: Style;
  readonly source: Style;
  readonly document: Style;
  readonly data: Style;
  readonly temporary: Style;
  readonly image: Style;
  readonly cursor: Style;
  readonly cursorMarked: Style;
  /** The drives on the frame of a panel, and the one the panel is on. */
  readonly drive: Style;
  readonly driveCurrent: Style;
  readonly bar: Style;
  readonly barKey: Style;
  /** The chosen title of the menu bar and item of a menu, and the letter in it. */
  readonly barSelected: Style;
  readonly barSelectedKey: Style;
  readonly dialog: Style;
  readonly dialogFrame: Style;
  /** The sign inside the close button of a window. */
  readonly dialogIcon: Style;
  readonly button: Style;
  readonly buttonDefault: Style;
  readonly buttonFocused: Style;
  readonly buttonShadow: Style;
  readonly input: Style;
  readonly inputSelected: Style;
  /** The label of the input line that has the focus; otherwise it is written as `dialog`. */
  readonly labelFocused: Style;
  /** A radio button or a checkbox of a dialog, and the one that has the focus. */
  readonly option: Style;
  readonly optionFocused: Style;
  readonly progress: Style;
  /** The command line under the views and in the console. */
  readonly commandLine: Style;
  /** What is behind a window, in its shadow. */
  readonly shadow: Style;
}

export interface DialogText {
  readonly title: string;
  /** Wrapped to the width of the dialog; `\n` starts a new line. */
  readonly text: string;
}

export interface Choice<T> {
  readonly value: T;
  readonly label: string;
}

export interface ChoiceDialog<T> extends DialogText {
  readonly buttons: readonly [Choice<T>, ...Choice<T>[]];
  /** The button that has the focus at first, the first one by default. */
  readonly initial?: NoInfer<T>;
}

export interface PromptDialog extends DialogText {
  /** What the input line holds at first, selected: typing replaces it. */
  readonly value?: string;
}

/**
 * A widget a dialog holds in a column above its buttons. It takes the focus if it has `key` or `type`, and is
 * asked for a key before the dialog acts on it. It keeps its own state, which its owner reads.
 */
export interface DialogItem extends Widget {
  /** The columns it would like; `Infinity` for as many as a dialog has. */
  width(): number;
  /** Rows it takes when it is `columns` wide. */
  height(columns: number): number;
  /** Rows it cannot do without when the screen is low; all of them by default. */
  readonly minHeight?: number;
  /** An empty row, which goes first when the screen is low. */
  readonly spacer?: boolean;
  /** A key while it has the focus; `true` takes it. */
  readonly key?: (event: InputOf<'key'>) => boolean;
  /** Typed or pasted characters while it has the focus; `true` takes them. */
  readonly type?: (text: string) => boolean;
}

export interface InputItem extends DialogItem {
  readonly value: string;
}

export interface RadioItem<T> extends DialogItem {
  value: T;
}

export interface CheckboxItem extends DialogItem {
  checked: boolean;
}

export interface StatusItem extends DialogItem {
  text: string;
}

export interface ProgressBarItem extends DialogItem {
  /** From 0 to 1; there is no bar without it. */
  done: number | undefined;
}

/** A line of text being edited, one row high. */
export interface LineEditor extends Widget {
  /** As typed or set: what cannot be shown is kept. */
  readonly value: string;
  insert(text: string): void;
  /** Takes `left`, `right`, `home`, `end`, `backspace` and `delete`; `false` for other keys. */
  press(key: string): boolean;
  /** Replaces the line, with the cursor at its end. */
  set(value: string): void;
}

export interface WindowOptions {
  /** Centered in the top frame; a long one keeps its end. */
  readonly title: () => string;
  /** At the right of the bottom frame. */
  readonly state: () => string;
  /** What is inside the frame; typing goes to it. */
  readonly content: Widget;
  /** What the close button does. */
  readonly close: () => void;
}

/** The items of a dialog that are ready made, the line editor and the window, in the colors of the theme. */
export interface Widgets {
  /** A line in the colors of the command line, for a view of its own. */
  readonly line: () => LineEditor;
  /** Wrapped to the width of the dialog; `\n` starts a new line. */
  readonly text: (text: string) => DialogItem;
  /** An empty row between two items. */
  readonly gap: () => DialogItem;
  /** A line to type in under its label. A `value` starts selected: typing replaces it. */
  readonly input: (options: { readonly label: string; readonly value?: string }) => InputItem;
  /** Radio buttons, one of which is `value`. */
  readonly radio: <T>(choices: readonly [Choice<T>, ...Choice<T>[]], value: NoInfer<T>) => RadioItem<T>;
  readonly checkbox: (label: string) => CheckboxItem;
  /** Text that changes while it is shown: lines are not wrapped, a long one keeps its end. */
  readonly status: (text: string) => StatusItem;
  readonly progressBar: () => ProgressBarItem;
  /** The frame of a window that is no dialog, for a view of its own. */
  readonly window: (options: WindowOptions) => Widget;
}

export interface DialogOptions<T> {
  readonly title: string;
  /** From the top. The focus moves through the items that take it in this order, then through the buttons. */
  readonly content: readonly DialogItem[];
  readonly buttons: readonly [Choice<T>, ...Choice<T>[]];
  /** The button that Enter presses away from the buttons and that is marked so; the first one by default. */
  readonly initial?: NoInfer<T>;
  /** The item that has the focus at first; without it the initial button has. */
  readonly focus?: DialogItem;
  /** Told of every press, `undefined` for a dismissal; `false` keeps the dialog open. */
  readonly press?: (value: NoInfer<T> | undefined) => boolean;
}

export interface OpenDialog<T> {
  /** The value of the button that closed it, `undefined` when dismissed or closed by its owner. */
  readonly closed: Promise<T | undefined>;
  readonly close: () => void;
}

/** A window that shows how far some work is, until its owner closes it. */
export interface Progress {
  /** Aborted when the user presses Cancel or dismisses the window, which stays. */
  readonly signal: AbortSignal;
  /**
   * Shows another text, not more often than the eye needs. A line too long for it keeps its end. With `done`,
   * from 0 to 1, there is a bar under the text.
   */
  update(text: string, done?: number): void;
  close(): void;
}

/**
 * Modal dialogs, drawn over all views; only the one opened last gets input. Esc and the close button dismiss
 * it, Enter presses the button with the focus, or from elsewhere the one marked as default, Tab and the arrows
 * move the focus.
 */
// A terminal too small for any of this has the input context `tooSmall` and no other; there Alt+X quits.
export interface Dialogs {
  /** A dialog made of items; `message`, `choose`, `prompt` and `progress` are the common ones. */
  open<T>(dialog: DialogOptions<T>): OpenDialog<T>;
  /** Resolves when it is closed. */
  message(dialog: DialogText): Promise<void>;
  /** The value of the pressed button, `undefined` when dismissed. */
  choose<T>(dialog: ChoiceDialog<T>): Promise<T | undefined>;
  /** The line as confirmed, which may be empty; `undefined` when dismissed or cancelled. */
  prompt(dialog: PromptDialog): Promise<string | undefined>;
  progress(dialog: DialogText): Progress;
}

/** Sizes and dates as Dos Navigator writes them, for what a row or a dialog shows. */
export interface Format {
  /** Digits are grouped by thousands; what does not fit `width` is counted in K, M and so on. */
  readonly size: (bytes: number, width: number) => string;
  /** Day, month and year, such as ` 7-04-93`, in local time. */
  readonly date: (date: Date) => string;
  readonly time: (date: Date) => string;
}

/** What the function-key bar says for a command; the button is there while a key of it can be pressed. */
export interface KeyBarButton {
  readonly command: VoidCommand;
  readonly label: string;
}

export interface KeyBar {
  /** Throws for a command that has a button. Returns the removal. */
  add(button: KeyBarButton): () => void;
}

export interface Ui extends Dialogs {
  readonly keyBar: KeyBar;
  readonly theme: Theme;
  /** Whether the views are hidden and the console shows. */
  readonly hidden: boolean;
  /**
   * Leaves the views for the console, where `line` is all that is drawn, as its last line, and `focus` is the
   * chain of input contexts. A dialog brings the views back by itself.
   */
  hide(line: Widget, focus: readonly string[]): Promise<void>;
  /** Brings the views back. */
  show(): Promise<void>;
  /** Writes a line into the console, for good; nothing while the views are shown. */
  print(text: string): void;
  /** Gives the terminal to `run`, for a program to write and read, and takes it back. Only from the console. */
  handOver<T>(run: () => Promise<T>): Promise<T>;
  readonly widgets: Widgets;
  readonly format: Format;
  /** Returns the removal. Views of `main` share the area; a later one is drawn over an earlier one. */
  add(view: View): () => void;
  /** Asks for a new frame. Any number of calls before it is drawn make one. */
  invalidate(): void;
  /** Columns a text takes when a surface writes it. */
  measure(text: string): number;
}

declare module 'dnjs-app/app' {
  interface BuiltinServices {
    ui: Ui;
  }
  interface Commands {
    'app.quit': void;
    /** Goes to the menu bar. */
    'menu.open': void;
    /** Brings the views back from the console. */
    'ui.show': void;
  }
}
