// The window of the viewer: the path in its frame, the lines of the file, and how far into it they are.
import type { Token } from 'dnjs-app/plugins/highlighting/contract';
import type { Theme, View, Widget, Widgets } from 'dnjs-app/plugins/ui/contract';

/** Rows the wheel moves by. */
const WHEEL = 3;

export interface ViewerViewOptions {
  readonly theme: Theme;
  readonly window: Widgets['window'];
  readonly title: string;
  readonly lines: () => readonly string[];
  /** The highlighted parts of each of the lines, at least for their first `columns`. */
  readonly tokens: (columns: number) => readonly (readonly Token[])[];
  /** How far into the file the lines reach, from 0 to 1. */
  readonly seen: () => number;
  /** Columns of each line that are left of the window. */
  readonly left: () => number;
  /** How many rows there are for lines, told with every frame. */
  readonly resize: (rows: number) => void;
  readonly scroll: (by: number) => void;
  readonly close: () => void;
}

export function createViewerView(options: ViewerViewOptions): View {
  const { theme } = options;
  const content: Widget = {
    draw(surface) {
      options.resize(surface.height);
      const left = options.left();
      // Not all of a long line: what is past the window costs time and is not seen.
      const shown = (left + surface.width) * 2;
      const colored = options.tokens(shown);
      for (const [row, line] of options.lines().slice(0, surface.height).entries()) {
        const parts = (colored[row] ?? []).map(({ from, to, kind }) => ({
          from,
          to,
          style: theme[kind],
        }));
        surface.text(-left, row, line.slice(0, shown), theme.text, parts);
      }
    },
    pointer(event) {
      if (event.type === 'wheel') {
        options.scroll(event.delta * WHEEL);
      }
      return true;
    },
  };
  return {
    area: 'full',
    context: 'viewer',
    ...options.window({
      title: () => options.title,
      state: () => {
        const left = options.left();
        return `${left ? `+${left}  ` : ''}${Math.floor(options.seen() * 100)}%`;
      },
      content,
      close: options.close,
    }),
  };
}
