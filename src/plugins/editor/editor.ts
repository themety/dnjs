// The editor while it is open: reading the file, saving it without losing anything, and leaving.
import type { App } from 'dnjs-app/app';
import type { HighlightedText } from 'dnjs-app/plugins/highlighting/contract';
import type { InputOf } from 'dnjs-app/plugins/input/contract';
import { createTextBuffer, type Line, type Move, type TextBuffer } from './buffer.ts';
import { decode, encode, MAX_SIZE, TOO_LARGE } from './content.ts';
import { createLayout } from './layout.ts';
import { createEditorView } from './views/editor.view.ts';

/** The keys that move the cursor, without modifiers. */
const MOVES: Partial<Record<string, Move>> = {
  up: 'up',
  down: 'down',
  left: 'left',
  right: 'right',
  home: 'home',
  end: 'end',
};

type Services = Pick<App, 'exit' | 'filesystems' | 'highlighting' | 'input' | 'panels' | 'ui'>;

export interface Editor {
  /** Edits the file under the cursor of the active panel; nothing for a directory. */
  open(): Promise<void>;
  save(): Promise<void>;
  /** Leaves the editor, asking about changes that were not saved. */
  close(): Promise<void>;
  /** `close`, and then the application ends. */
  quit(): Promise<void>;
  undo(): void;
  /** `true` takes the key. */
  key(event: InputOf<'key'>): boolean;
  type(text: string): void;
  /** Whether leaving now would lose something. */
  readonly modified: boolean;
}

interface Edited {
  readonly buffer: TextBuffer;
  /** The file itself, with the links on the way to it followed. */
  readonly location: string;
  readonly title: string;
  readonly marked: boolean;
  /** What the file held when it was last read or written here. */
  original: Uint8Array;
  /** Rows of the window, as last drawn. */
  rows: number;
  readonly leave: () => void;
}

export function createEditor({ exit, filesystems, highlighting, input, panels, ui }: Services): Editor {
  let edited: Edited | undefined;
  /** Opening, saving or asking: one at a time. */
  let busy = false;
  let escaped = false;

  /** Runs `step` unless another one is under way; `false` then. */
  const alone = async (step: () => Promise<boolean>) => {
    if (busy) {
      return false;
    }
    busy = true;
    try {
      return await step();
    } finally {
      busy = false;
    }
  };

  const report = (title: string, path: string, reason: string) => ui.message({ title, text: `${path}\n${reason}` });

  /** `undefined` for a file that is gone. */
  const onDisk = async (location: string, length: number) => {
    try {
      return await filesystems.read(location, 0, length);
    } catch (error) {
      if (error instanceof Error && 'code' in error && error.code === 'not-found') {
        return undefined;
      }
      throw error;
    }
  };

  /** `true` when the file holds what the editor does. */
  const write = async (file: Edited) => {
    const { buffer, location, title } = file;
    if (!buffer.modified) {
      return true;
    }
    const revision = buffer.revision;
    const content = encode({ text: buffer.toString(), marked: file.marked });
    try {
      // The content tells, where a date may not: one byte more shows a file that grew.
      const found = await onDisk(location, file.original.length + 1);
      if (!found || !Buffer.from(found).equals(file.original)) {
        const choice = await ui.choose({
          title: 'Save',
          text: `${title}\nThe file was ${found ? 'changed' : 'deleted'} on disk.`,
          buttons: [
            { value: 'overwrite', label: found ? 'Overwrite' : 'Create' },
            { value: 'cancel', label: 'Cancel' },
          ],
          initial: 'cancel',
        });
        if (choice !== 'overwrite') {
          return false;
        }
      }
      await filesystems.write(location, content);
    } catch (error) {
      await report('Save', title, filesystems.describe(error));
      return false;
    }
    file.original = content;
    buffer.saved(revision);
    ui.invalidate();
    await panels.refresh();
    return true;
  };

  /** `true` once the editor is closed. */
  const leave = () =>
    alone(async () => {
      const file = edited;
      if (!file) {
        return true;
      }
      if (file.buffer.modified) {
        const choice = await ui.choose({
          title: 'Editor',
          text: `${file.title}\nSave the changes?`,
          buttons: [
            { value: 'save', label: 'Save' },
            { value: 'discard', label: 'Discard' },
            { value: 'cancel', label: 'Cancel' },
          ],
        });
        // What was typed while the file was being written is not saved: the editor stays.
        const done = choice === 'discard' || (choice === 'save' && (await write(file)) && !file.buffer.modified);
        if (!done) {
          return false;
        }
      }
      file.leave();
      edited = undefined;
      return true;
    });

  const show = async (location: string) => {
    const title = filesystems.display(location);
    let real: string;
    let bytes: Uint8Array;
    try {
      real = await filesystems.realPath(location);
      const { type, size } = await filesystems.stat(real);
      if (type === 'directory') {
        return;
      }
      // Not read at all when it says it is too large.
      if (size > MAX_SIZE) {
        await report('Edit', title, TOO_LARGE);
        return;
      }
      // Copied, to hold no more than the file.
      bytes = new Uint8Array(await filesystems.read(real, 0, MAX_SIZE + 1));
    } catch (error) {
      await report('Edit', title, filesystems.describe(error));
      return;
    }
    const decoded = decode(bytes);
    if ('refused' in decoded) {
      await report('Edit', title, decoded.refused);
      return;
    }
    const layout = createLayout((character) => ui.measure(character));
    let highlighted: HighlightedText | undefined;
    const buffer = createTextBuffer(decoded.text, layout, (at, removed, inserted) =>
      highlighted?.replace(at, removed, inserted.map(whole)),
    );
    highlighted = highlighting.open(filesystems.name(location), buffer.lines.map(whole), () => ui.invalidate());
    const remove = ui.add(
      createEditorView({
        theme: ui.theme,
        window: ui.widgets.window,
        title,
        buffer,
        layout,
        tokens: (slices) => highlighted?.tokens(slices) ?? [],
        resize(rows) {
          if (edited) {
            edited.rows = rows;
          }
        },
        changed: () => ui.invalidate(),
        close: () => void leave(),
      }),
    );
    const release = input.focus(['editor', 'global']);
    escaped = false;
    edited = {
      buffer,
      location: real,
      title,
      marked: decoded.marked,
      original: bytes,
      rows: 1,
      leave() {
        highlighted?.close();
        release();
        remove();
      },
    };
  };

  /** Does something to the text, and shows it. */
  const change = (run: (buffer: TextBuffer, rows: number) => void) => {
    if (edited) {
      run(edited.buffer, edited.rows);
      ui.invalidate();
    }
  };

  return {
    get modified() {
      return edited?.buffer.modified ?? false;
    },
    async open() {
      const location = panels.current;
      if (location !== undefined && !edited) {
        await alone(async () => {
          await show(location);
          return true;
        });
      }
    },
    async save() {
      const file = edited;
      if (file) {
        await alone(() => write(file));
      }
    },
    async close() {
      await leave();
    },
    async quit() {
      if (await leave()) {
        await exit();
      }
    },
    undo() {
      change((buffer) => buffer.undo());
    },
    type(text) {
      escaped = false;
      change((buffer) => buffer.insert(text));
    },
    key({ key, ctrl, alt, shift }) {
      const again = escaped;
      escaped = false;
      if (alt || shift) {
        return false;
      }
      if (ctrl) {
        if (key !== 'home' && key !== 'end') {
          return false;
        }
        change((buffer) => buffer.move(key === 'home' ? 'start' : 'finish'));
        return true;
      }
      const move = MOVES[key];
      if (key === 'escape') {
        // As on the command line: a digit after one Esc stands for a function key.
        if (again) {
          void leave();
        }
        escaped = !again;
      } else if (move) {
        change((buffer) => buffer.move(move));
      } else if (key === 'pageUp' || key === 'pageDown') {
        change((buffer, rows) => buffer.move(key === 'pageUp' ? 'up' : 'down', rows));
      } else if (key === 'enter' || key === 'tab') {
        change((buffer) => buffer.insert(key === 'enter' ? '\n' : '\t'));
      } else if (key === 'backspace' || key === 'delete') {
        change((buffer) => buffer.erase(key));
      } else {
        return false;
      }
      return true;
    },
  };
}

/** A line with its break, as it is in the file. */
function whole({ text, end }: Line): string {
  return text + end;
}
