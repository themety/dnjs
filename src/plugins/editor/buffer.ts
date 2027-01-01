// The text being edited: its lines, the cursor, and the changes that can be taken back. What is not edited
// stays byte for byte, line breaks of both kinds included.
import type { Layout } from './layout.ts';

export interface Line {
  readonly text: string;
  /** The last line, and no other, has none. */
  readonly end: '' | '\n' | '\r\n';
}

export interface Cursor {
  readonly line: number;
  /** In code units, between two characters. */
  readonly column: number;
}

export type Move = 'left' | 'right' | 'up' | 'down' | 'home' | 'end' | 'start' | 'finish';

export interface TextBuffer {
  readonly lines: readonly Line[];
  readonly cursor: Cursor;
  /** Names the content: the same after an undo as before the change it took back. */
  readonly revision: number;
  /** Whether it differs from what `saved` was last told of. */
  readonly modified: boolean;
  /** `\n` in `text` breaks the line, the way the text breaks its lines. */
  insert(text: string): void;
  /** Takes the character before or at the cursor, or the line break there. */
  erase(key: 'backspace' | 'delete'): void;
  /** `count` is for `up` and `down`. */
  move(to: Move, count?: number): void;
  /** Puts the cursor at a column of the screen. */
  place(line: number, column: number): void;
  undo(): void;
  /** `revision` is what a file holds now. */
  saved(revision: number): void;
  toString(): string;
}

/** Lines that took the place of others. */
interface Change {
  /** Characters typed or erased one by one make one change. */
  readonly kind: 'type' | 'backspace' | 'delete' | 'other';
  revision: number;
  readonly at: number;
  readonly removed: readonly Line[];
  inserted: readonly Line[];
  readonly before: Cursor;
  after: Cursor;
}

const segmenter = new Intl.Segmenter();

/** `replaced` is told which lines took the place of `removed` ones from `at` on. */
export function createTextBuffer(
  content: string,
  layout: Layout,
  replaced: (at: number, removed: number, inserted: readonly Line[]) => void = () => {},
): TextBuffer {
  let lines = split(content);
  /** What a new line break is, the first one of the text. */
  const lineBreak = lines[0]?.end || '\n';
  let cursor: Cursor = { line: 0, column: 0 };
  const changes: Change[] = [];
  let revisions = 0;
  let savedRevision = 0;
  /** The next change does not join the last one. */
  let sealed = false;
  /** The column of the screen that Up and Down keep to. */
  let goal: number | undefined;

  const revision = () => changes.at(-1)?.revision ?? 0;
  const lineAt = (at: number): Line => lines[at] ?? { text: '', end: '' };
  const current = () => lineAt(cursor.line);

  const replace = (at: number, count: number, inserted: readonly Line[]) => {
    const [only] = inserted;
    if (count === 1 && inserted.length === 1 && only) {
      lines[at] = only;
    } else {
      // Not `splice`, which takes its lines as arguments: a paste can be longer than the stack.
      lines = lines.slice(0, at).concat(inserted, lines.slice(at + count));
    }
    replaced(at, count, inserted);
  };

  const change = (kind: Change['kind'], count: number, at: number, inserted: readonly Line[], wanted: Cursor) => {
    // What was put in or taken out may have joined the characters around the cursor into one.
    const after = { line: wanted.line, column: boundary(inserted[wanted.line - at]?.text ?? '', wanted.column) };
    const last = changes.at(-1);
    const joins =
      !sealed && kind !== 'other' && last?.kind === kind && last.at === at && count === 1 && last.inserted.length === 1;
    const removed = lines.slice(at, at + count);
    replace(at, count, inserted);
    if (joins) {
      last.inserted = inserted;
      last.after = after;
      last.revision = ++revisions;
    } else {
      changes.push({
        kind,
        revision: ++revisions,
        at,
        removed,
        inserted,
        before: cursor,
        after,
      });
    }
    cursor = after;
    sealed = false;
    goal = undefined;
  };

  const goTo = (line: number, column: number) => {
    cursor = { line, column };
    sealed = true;
    goal = undefined;
  };

  return {
    get lines() {
      return lines;
    },
    get cursor() {
      return cursor;
    },
    get revision() {
      return revision();
    },
    get modified() {
      return revision() !== savedRevision;
    },
    insert(text) {
      if (!text) {
        return;
      }
      const { line, column } = cursor;
      const { text: old, end } = current();
      const parts = text.split('\n');
      const last = parts.length - 1;
      const inserted = parts.map((part, i): Line => ({
        text: `${i === 0 ? old.slice(0, column) : ''}${part}${i === last ? old.slice(column) : ''}`,
        end: i === last ? end : lineBreak,
      }));
      const after = {
        line: line + last,
        column: (last === 0 ? column : 0) + (parts[last]?.length ?? 0),
      };
      // Each word typed is a step of its own.
      const typed = !last && text !== ' ' && segmenter.segment(text).containing(0)?.segment === text;
      change(typed ? 'type' : 'other', 1, line, inserted, after);
    },
    erase(key) {
      const { line, column } = cursor;
      const { text, end } = current();
      const back = key === 'backspace';
      if (back ? column > 0 : column < text.length) {
        const from = back ? previous(text, column) : column;
        const to = back ? column : next(text, column);
        change(key, 1, line, [{ text: text.slice(0, from) + text.slice(to), end }], { line, column: from });
      } else if (back ? line > 0 : line < lines.length - 1) {
        // The break between two lines goes.
        const at = back ? line - 1 : line;
        const [first, second] = [lineAt(at), lineAt(at + 1)];
        const joined = { text: first.text + second.text, end: second.end };
        change('other', 2, at, [joined], { line: at, column: first.text.length });
      }
    },
    move(to, count = 1) {
      const { line, column } = cursor;
      const { text } = current();
      const lastLine = lines.length - 1;
      if (to === 'up' || to === 'down') {
        const wanted = goal ?? layout.columnOf(text, column);
        const at = Math.max(0, Math.min(lastLine, line + (to === 'up' ? -count : count)));
        goTo(at, layout.indexAt(lineAt(at).text, wanted));
        goal = wanted;
      } else if (to === 'left') {
        if (column > 0) {
          goTo(line, previous(text, column));
        } else if (line > 0) {
          goTo(line - 1, lineAt(line - 1).text.length);
        }
      } else if (to === 'right') {
        if (column < text.length) {
          goTo(line, next(text, column));
        } else if (line < lastLine) {
          goTo(line + 1, 0);
        }
      } else if (to === 'home' || to === 'end') {
        goTo(line, to === 'home' ? 0 : text.length);
      } else if (to === 'start') {
        goTo(0, 0);
      } else {
        goTo(lastLine, lineAt(lastLine).text.length);
      }
    },
    place(line, column) {
      const at = Math.max(0, Math.min(lines.length - 1, line));
      goTo(at, layout.indexAt(lineAt(at).text, Math.max(0, column)));
    },
    undo() {
      const last = changes.pop();
      if (last) {
        replace(last.at, last.inserted.length, last.removed);
        goTo(last.before.line, last.before.column);
      }
    },
    saved(at) {
      savedRevision = at;
      // Or typing on would change what counts as saved.
      sealed = true;
    },
    toString: () => lines.map(({ text, end }) => text + end).join(''),
  };
}

/** Where the character before `column` begins. */
function previous(text: string, column: number): number {
  return segmenter.segment(text).containing(column - 1)?.index ?? 0;
}

/** `column`, or the end of the character it is in the middle of. */
function boundary(text: string, column: number): number {
  const found = segmenter.segment(text).containing(column);
  return found && found.index < column ? found.index + found.segment.length : column;
}

/** Where the character at `column` ends. */
function next(text: string, column: number): number {
  const found = segmenter.segment(text).containing(column);
  return found ? found.index + found.segment.length : text.length;
}

function split(content: string): Line[] {
  const lines: Line[] = [];
  let from = 0;
  for (let at = content.indexOf('\n'); at !== -1; at = content.indexOf('\n', from)) {
    const windows = at > from && content[at - 1] === '\r';
    lines.push({ text: content.slice(from, windows ? at - 1 : at), end: windows ? '\r\n' : '\n' });
    from = at + 1;
  }
  lines.push({ text: content.slice(from), end: '' });
  return lines;
}
