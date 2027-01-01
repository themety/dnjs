// The viewer while it is open: which file, how far into it, and leaving it.
import type { App } from 'dnjs-app/app';
import { type Coloring, createColoring, MAX_SIZE } from './coloring.ts';
import { createPager, type Pager } from './pager.ts';
import { createViewerView } from './views/viewer.view.ts';

/** Columns one Left or Right moves by. */
const STEP = 8;

type Services = Pick<App, 'filesystems' | 'highlighting' | 'input' | 'panels' | 'ui'>;

export interface Viewer {
  /** Shows the file under the cursor of the active panel; nothing for a directory. */
  open(): Promise<void>;
  close(): void;
  /** Moves by lines. */
  move(by: number): Promise<void>;
  /** Moves by as many lines as are shown. */
  page(direction: -1 | 1): Promise<void>;
  toStart(): Promise<void>;
  toEnd(): Promise<void>;
  /** Moves sideways. */
  pan(direction: -1 | 1): void;
}

export function createViewer({ filesystems, highlighting, input, panels, ui }: Services): Viewer {
  interface Shown {
    readonly pager: Pager;
    readonly title: string;
    rows: number;
    left: number;
    coloring?: Coloring | undefined;
    readonly close: () => void;
  }
  let shown: Shown | undefined;
  let opening = false;

  const close = () => {
    shown?.close();
    shown = undefined;
  };

  /** Runs a step of the pager; a file that cannot be read any more closes the viewer. */
  const step = async (run: (pager: Pager) => Promise<void>) => {
    const current = shown;
    if (!current) {
      return;
    }
    try {
      await run(current.pager);
      ui.invalidate();
    } catch (error) {
      if (shown === current) {
        close();
        await ui.message({ title: 'View', text: `${current.title}\n${filesystems.describe(error)}` });
      }
    }
  };

  /** Reads the whole file beside the pager; the colors come when it is there. */
  const color = async (file: Shown, name: string, path: string, size: number) => {
    let bytes: Uint8Array;
    try {
      bytes = await filesystems.read(path, 0, size);
    } catch {
      // The pager reads the same file, and tells of what it cannot.
      return;
    }
    if (shown === file) {
      file.coloring = createColoring(bytes, (lines) => highlighting.open(name, lines, () => ui.invalidate()));
      ui.invalidate();
    }
  };

  const show = async (location: string) => {
    const title = filesystems.display(location);
    const name = filesystems.name(location);
    let real: string;
    let size: number;
    let pager: Pager;
    try {
      // A link has the size of what it leads to.
      real = await filesystems.realPath(location);
      const info = await filesystems.stat(real);
      size = info.size;
      if (info.type === 'directory') {
        return;
      }
      // A file that cannot be read opens no window. The pager does not tell: a pipe has no size to read.
      await filesystems.read(real, 0, 0);
      pager = createPager((offset, length) => filesystems.read(real, offset, length), size);
    } catch (error) {
      await ui.message({ title: 'View', text: `${title}\n${filesystems.describe(error)}` });
      return;
    }
    const remove = ui.add(
      createViewerView({
        theme: ui.theme,
        window: ui.widgets.window,
        title,
        lines: () => pager.lines,
        tokens: (columns) => shown?.coloring?.tokens(pager.sources, columns) ?? [],
        seen: () => pager.seen,
        left: () => shown?.left ?? 0,
        resize(rows) {
          if (shown && shown.rows !== rows) {
            shown.rows = rows;
            void step((current) => current.show(rows));
          }
        },
        scroll: (by) => void step((current) => current.move(by)),
        close,
      }),
    );
    const release = input.focus(['viewer', 'global']);
    const file: Shown = {
      pager,
      title,
      rows: 1,
      left: 0,
      close() {
        file.coloring?.close();
        release();
        remove();
      },
    };
    shown = file;
    if (size > 0 && size <= MAX_SIZE && highlighting.knows(name)) {
      void color(file, name, real, size);
    }
  };

  return {
    async open() {
      const location = panels.current;
      if (location === undefined || shown || opening) {
        return;
      }
      opening = true;
      try {
        await show(location);
      } finally {
        opening = false;
      }
    },
    close,
    move: (by) => step((pager) => pager.move(by)),
    page: (direction) => step((pager) => pager.move(direction * (shown?.rows ?? 1))),
    toStart() {
      if (shown) {
        shown.left = 0;
      }
      return step((pager) => pager.toStart());
    },
    toEnd() {
      if (shown) {
        shown.left = 0;
      }
      return step((pager) => pager.toEnd());
    },
    pan(direction) {
      if (shown) {
        shown.left = Math.max(0, shown.left + direction * STEP);
        ui.invalidate();
      }
    },
  };
}
