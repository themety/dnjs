// The modal dialogs: which are open, and what the keyboard does in the one on top.
import type { InputOf, InputService } from 'dnjs-app/plugins/input/contract';
import type { DialogItem, Dialogs, DialogOptions, OpenDialog, Theme, View, Widgets } from './contract.ts';
import { createDialogView } from './views/dialog.view.ts';

/** How long a new text of a progress window may wait, so that fast work is not slowed by drawing. */
const PROGRESS_MS = 50;

/** What has the focus: an item, or the button of this number. */
export type Focus = DialogItem | number;

/** An open dialog, as its view shows it. */
export interface Dialog {
  readonly title: string;
  readonly content: readonly DialogItem[];
  readonly buttons: readonly string[];
  /** The button Enter presses while the focus is not on one. */
  readonly fallback: number;
  readonly focus: Focus;
  /** Whether no other dialog is on top of it. */
  readonly active: boolean;
  /** A button, or `undefined` for a dismissal. Does nothing under another dialog, as `focusOn`. */
  press(button: number | undefined): void;
  /** Moves the focus to an item that takes it; other widgets are left alone. */
  focusOn(item: unknown): void;
}

interface Open extends Dialog {
  focus: Focus;
}

/** `show` puts a view over all others and returns its removal; `changed` asks for a frame. */
export function createDialogs(
  input: InputService,
  show: (view: View) => () => void,
  widgets: Widgets,
  theme: Theme,
  measure: (grapheme: string) => number,
  changed: () => void,
): Dialogs {
  /** The last one is on top. */
  const stack: Open[] = [];

  const open = <T>(options: DialogOptions<T>): OpenDialog<T> => {
    const { title, content, buttons, initial, focus, press } = options;
    const { promise, resolve } = Promise.withResolvers<T | undefined>();
    const fallback = Math.max(
      buttons.findIndex(({ value }) => value === initial),
      0,
    );
    const dialog: Open = {
      title,
      content,
      buttons: buttons.map(({ label }) => label),
      fallback,
      focus: focus ?? fallback,
      get active() {
        return stack.at(-1) === dialog;
      },
      press(button) {
        if (!dialog.active) {
          return;
        }
        const value = button === undefined ? undefined : buttons[button]?.value;
        if (press?.(value) ?? true) {
          close(value);
        }
      },
      focusOn(item) {
        const found = content.find((candidate) => candidate === item);
        if (dialog.active && found && takesFocus(found)) {
          dialog.focus = found;
          changed();
        }
      },
    };
    stack.push(dialog);
    const hide = show(createDialogView(dialog, theme, measure));
    const release = input.focus(['dialog']);
    const close = (value: T | undefined) => {
      const at = stack.indexOf(dialog);
      if (at !== -1) {
        stack.splice(at, 1);
        hide();
        release();
        resolve(value);
      }
    };
    return { closed: promise, close: () => close(undefined) };
  };

  input.on('dialog', 'key', (event) => {
    const dialog = stack.at(-1);
    if (!dialog) {
      return false;
    }
    handleKey(dialog, event);
    changed();
    return true;
  });
  input.on('dialog', 'text', ({ text }) => {
    const dialog = stack.at(-1);
    if (typeof dialog?.focus === 'object' && dialog.focus.type?.(text)) {
      changed();
    }
    return dialog !== undefined;
  });

  return {
    open,
    async message({ title, text }) {
      await open({
        title,
        content: [widgets.text(text)],
        buttons: [{ value: true, label: 'OK' }],
      }).closed;
    },
    choose({ title, text, buttons, initial }) {
      return open({
        title,
        content: [widgets.text(text)],
        buttons,
        ...(initial === undefined ? {} : { initial }),
      }).closed;
    },
    async prompt({ title, text, value = '' }) {
      const line = widgets.input({ label: text, value });
      const confirmed = await open({
        title,
        content: [line],
        buttons: [
          { value: true, label: 'OK' },
          { value: false, label: 'Cancel' },
        ],
        focus: line,
      }).closed;
      return confirmed ? line.value : undefined;
    },
    progress({ title, text }) {
      const controller = new AbortController();
      const status = widgets.status(text);
      const bar = widgets.progressBar();
      // Its owner closes it, when the work has stopped.
      const { close } = open({
        title,
        content: [status, bar],
        buttons: [{ value: true, label: 'Cancel' }],
        press: () => {
          controller.abort();
          return false;
        },
      });
      let waiting: NodeJS.Timeout | undefined;
      return {
        signal: controller.signal,
        update(next, done) {
          status.text = next;
          bar.done = done;
          waiting ??= setTimeout(() => {
            waiting = undefined;
            changed();
          }, PROGRESS_MS);
        },
        close() {
          clearTimeout(waiting);
          close();
        },
      };
    },
  };
}

function takesFocus(item: DialogItem): boolean {
  return Boolean(item.key ?? item.type);
}

/** The item with the focus is asked first; what it does not take moves the focus or presses a button. */
function handleKey(dialog: Open, event: InputOf<'key'>): void {
  const { focus, buttons, content } = dialog;
  const { key, ctrl, alt, shift } = event;
  if ((typeof focus === 'object' && focus.key?.(event)) || ctrl || alt) {
    return;
  }
  const items = content.filter(takesFocus);
  if (key === 'escape') {
    dialog.press(undefined);
  } else if (key === 'enter') {
    dialog.press(typeof focus === 'number' ? focus : dialog.fallback);
  } else if (key === 'tab') {
    const controls: Focus[] = [...items, ...buttons.keys()];
    const next = (controls.indexOf(focus) + (shift ? -1 : 1) + controls.length) % controls.length;
    dialog.focus = controls[next] ?? focus;
  } else if (typeof focus === 'number') {
    const button = (by: number) => (focus + by + buttons.length) % buttons.length;
    if (key === 'up' && items.length) {
      dialog.focus = items.at(-1) ?? focus;
    } else if (key === 'left' || key === 'up') {
      dialog.focus = button(-1);
    } else if (key === 'right' || key === 'down') {
      dialog.focus = button(1);
    }
  } else if (key === 'up') {
    dialog.focus = items[items.indexOf(focus) - 1] ?? focus;
  } else if (key === 'down') {
    dialog.focus = items[items.indexOf(focus) + 1] ?? dialog.fallback;
  }
}
