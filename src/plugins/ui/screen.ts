// The layout of the screen: where the views are, which are the roots of the widget tree.
import type { InputOf } from 'dnjs-app/plugins/input/contract';
import type { Frame, Position, Size, Style } from 'dnjs-app/plugins/pi-terminal/contract';
import type { Surface, Theme, View, Widget } from './contract.ts';
import { createCanvas } from './surface.ts';
import { contains, deliver, drawTree, type Node } from './tree.ts';
import { createTooSmallView, MIN_SIZE } from './views/too-small.view.ts';

export interface Screen {
  readonly add: (view: View) => () => void;
  /** Like `add`, for a view that gets the whole screen and stays over all views of `add`. */
  readonly addModal: (view: View) => () => void;
  /** Draws a frame of `size`. */
  render(size: Size): Frame;
  /** Draws `widget` alone, as a frame of one row in the colors of the console. */
  renderLine(widget: Widget, columns: number): Frame;
  /** The topmost view at `position`, as last drawn; `top` views are not there for the wheel. */
  viewAt(position: Position, type: 'click' | 'wheel'): View | undefined;
  /** Offers the pointer to the widgets of `view`, if that is the topmost view under it. */
  pointer(view: View, event: InputOf<'click' | 'wheel'>): boolean;
}

interface Placed {
  readonly view: View;
  readonly surface: Surface;
}

/** No colors of its own: those of the terminal. */
const CONSOLE: Style = {};

/** `failed` is told about a widget that throws; the others are still drawn. */
export function createScreen(
  theme: Theme,
  measure: (grapheme: string) => number,
  failed: (error: unknown) => void,
): Screen {
  const views = new Set<{ view: View }>();
  const modals = new Set<{ view: View }>();
  const tooSmall = createTooSmallView(theme);
  /** The trees of the views, the topmost last. */
  let drawn: readonly Node<View>[] = [];

  const insert = (into: Set<{ view: View }>, view: View) => {
    const entry = { view };
    into.add(entry);
    return () => {
      into.delete(entry);
      // Gone for the pointer at once, not only with the next frame.
      drawn = drawn.filter((node) => node.widget !== view);
    };
  };

  const place = (surface: Surface): Placed[] => {
    const all = Array.from(views, ({ view }) => view);
    let bottom = surface.height;
    // A height that is not a whole number of rows would break the frame.
    const rows = (view: View) => Math.max(0, Math.min(Math.floor(view.height ?? 1) || 0, bottom));
    // The first one added is the lowest.
    const below = all
      .filter((view) => view.area === 'bottom')
      .map((view) => {
        const height = rows(view);
        bottom -= height;
        return { view, surface: surface.region(0, bottom, surface.width, height) };
      });
    const main = all
      .filter((view) => view.area === 'main')
      .map((view) => ({ view, surface: surface.region(0, 0, surface.width, bottom) }));
    const top = all
      .filter((view) => view.area === 'top')
      .map((view) => ({ view, surface: surface.region(0, 0, surface.width, rows(view)) }));
    surface.fill(0, 0, surface.width, bottom, theme.desktop, '░');
    // The first bottom view is the function-key bar, which nothing but a dialog covers.
    const bar = below[0]?.surface.height ?? 0;
    const full = all
      .filter((view) => view.area === 'full')
      .map((view) => ({ view, surface: surface.region(0, 0, surface.width, surface.height - bar) }));
    const over = Array.from(modals, ({ view }) => ({ view, surface }));
    return [...main, ...top, ...below, ...full, ...over];
  };

  const topmost = (position: Position, type: 'click' | 'wheel') =>
    drawn.findLast((node) => (type === 'click' || node.widget.area !== 'top') && contains(node, position));

  return {
    add: (view) => insert(views, view),
    addModal: (view) => insert(modals, view),
    render(size) {
      const canvas = createCanvas(size.columns, size.rows, theme.text, measure);
      const { surface } = canvas;
      if (size.columns < MIN_SIZE.columns || size.rows < MIN_SIZE.rows) {
        drawn = [];
        drawTree(tooSmall, surface, failed);
        return canvas.frame();
      }
      drawn = place(surface).map(({ view, surface: own }) => {
        // The cursor of what is under would show through.
        if (view.area === 'full' || Array.from(modals).some((entry) => entry.view === view)) {
          canvas.hideCursor();
        }
        return drawTree(view, own, failed);
      });
      return canvas.frame();
    },
    renderLine(widget, columns) {
      const canvas = createCanvas(columns, 1, CONSOLE, measure);
      drawTree(widget, canvas.surface, failed, true);
      // The line stands among what programs wrote, light or dark as the user set their terminal.
      canvas.surface.restyle(0, 0, columns, 1, CONSOLE);
      return canvas.frame();
    },
    viewAt: (position, type) => topmost(position, type)?.widget,
    pointer(view, event) {
      const node = topmost(event, event.type);
      return node?.widget === view && deliver(node, event);
    },
  };
}
