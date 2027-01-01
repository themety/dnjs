// The window of the editor: the lines around the cursor, which stays in sight.
import type { Slice, Token } from 'dnjs-app/plugins/highlighting/contract';
import type { Theme, View, Widget, Widgets } from 'dnjs-app/plugins/ui/contract';
import type { TextBuffer } from '../buffer.ts';
import type { Layout } from '../layout.ts';

/** Rows the wheel moves by. */
const WHEEL = 3;

export interface EditorViewOptions {
  readonly theme: Theme;
  readonly window: Widgets['window'];
  readonly title: string;
  readonly buffer: TextBuffer;
  readonly layout: Layout;
  /** The highlighted parts of each of the slices of the buffer's lines. */
  readonly tokens: (slices: readonly Slice[]) => readonly (readonly Token[])[];
  /** How many rows there are for lines, told with every frame. */
  readonly resize: (rows: number) => void;
  /** The pointer moved the cursor. */
  readonly changed: () => void;
  readonly close: () => void;
}

export function createEditorView({
  theme,
  window,
  title,
  buffer,
  layout,
  tokens,
  resize,
  changed,
  close,
}: EditorViewOptions): View {
  /** The first shown line and column. */
  let top = 0;
  let left = 0;
  const column = () => layout.columnOf(buffer.lines[buffer.cursor.line]?.text ?? '', buffer.cursor.column);

  const content: Widget = {
    draw(surface, focused) {
      const { width, height } = surface;
      resize(height);
      const { line } = buffer.cursor;
      const at = column();
      // As little scrolling as shows the cursor.
      top = Math.max(Math.min(top, line), line - height + 1, 0);
      left = Math.max(Math.min(left, at), at - width + 1, 0);
      const seen = buffer.lines.slice(top, top + height);
      // Only what is in the window: a line may be very long.
      const colored = tokens(
        seen.map(({ text }, row) => ({
          line: top + row,
          from: layout.indexAt(text, left),
          to: layout.indexAt(text, left + width),
        })),
      );
      for (const [row, { text }] of seen.entries()) {
        const parts = layout.expanded(text, colored[row] ?? []).map(({ from, to, kind }) => ({
          from,
          to,
          style: theme[kind],
        }));
        surface.text(-left, row, layout.expand(text, left + width), theme.text, parts);
      }
      if (focused) {
        surface.cursor(at - left, line - top);
      }
    },
    pointer(event) {
      if (event.type === 'wheel') {
        buffer.move(event.delta < 0 ? 'up' : 'down', WHEEL);
      } else if (event.button === 'left') {
        buffer.place(top + event.y, left + event.x);
      }
      changed();
      return true;
    },
  };

  return {
    area: 'full',
    context: 'editor',
    ...window({
      title: () => `${title}${buffer.modified ? ' *' : ''}`,
      state: () => `${buffer.cursor.line + 1}:${column() + 1}`,
      content,
      close,
    }),
  };
}
