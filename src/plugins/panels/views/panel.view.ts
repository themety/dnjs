// One file panel: the frame with the path, the columns, a line about the item under the cursor, and what the
// pointer does in it.
import type { PanelFooter } from 'dnjs-app/plugins/panels/contract';
import type { Format, Surface, Theme, Widget } from 'dnjs-app/plugins/ui/contract';
import { groupOf } from '../highlight.ts';
import type { Item, Panel, SortKey } from '../panel.ts';

/** Rows the wheel moves the cursor by. */
const WHEEL = 3;
/** The name keeps at least as much as a DOS name takes; further columns appear while it does. */
const NAME = 12;
const SIZE = 10;

interface Column {
  readonly title: string;
  /** The order a click on its title asks for. */
  readonly sort: SortKey;
  /** Its title carries the arrow of that order. */
  readonly arrow?: boolean;
  readonly width: number;
  readonly right?: boolean;
  readonly value: (item: Item, format: Format) => string;
}

/** What the name column says about an order that no shown column stands for. */
const SORT_TITLES: Readonly<Record<SortKey, string>> = {
  name: 'Name',
  extension: 'Ext',
  date: 'Date',
  size: 'Size',
};

const COLUMNS: readonly Column[] = [
  {
    title: 'Size',
    sort: 'size',
    arrow: true,
    width: SIZE,
    right: true,
    value: (item, format) => {
      if (item.up) {
        return '<UP--DIR>';
      }
      if (item.directory) {
        return '<SUB-DIR>';
      }
      return item.size === undefined ? '' : format.size(item.size, SIZE);
    },
  },
  {
    title: 'Date',
    sort: 'date',
    arrow: true,
    width: 8,
    value: (item, format) => (item.modified ? format.date(item.modified) : ''),
  },
  {
    title: 'Time',
    sort: 'date',
    width: 5,
    value: (item, format) => (item.modified ? format.time(item.modified) : ''),
  },
];

export interface PanelViewOptions {
  readonly theme: Theme;
  readonly format: Format;
  /** Columns a text takes on screen. */
  readonly measure: (text: string) => number;
  /** The location of a panel as the user knows it. */
  readonly title: (panel: Panel) => string;
  readonly active: () => Panel;
  readonly activate: (panel: Panel) => void;
  /** Opens the item under the cursor of the active panel. */
  readonly open: () => void;
  /** What other plugins put on the bottom frame of a panel. */
  readonly footers: (panel: Panel) => readonly PanelFooter[];
  /** Told about a footer that throws when asked for its width; the others are still placed. */
  readonly failed: (error: unknown) => void;
}

/** What is where on a drawn panel, in the coordinates of its surface. */
interface Drawn {
  /** The item and not its place, as the list may be sorted or read again before the next frame. */
  readonly itemAt: (y: number) => Item | undefined;
  /** The order asked for by the column title at `x`, `y`. */
  readonly sortAt: (x: number, y: number) => SortKey | undefined;
}

export function createPanelView(panel: Panel, options: PanelViewOptions): Widget {
  let drawn: Drawn | undefined;

  return {
    layout({ width, height }) {
      // On the bottom frame between its corners, one after another with a piece of the frame between.
      let x = 1;
      return options.footers(panel).flatMap((footer) => {
        const columns = columnsOf(footer, Math.max(0, width - 1 - x), options.failed);
        if (!columns) {
          return [];
        }
        const placement = {
          widget: footer,
          x,
          y: height - 1,
          width: columns,
          height: 1,
        };
        x += columns + 1;
        return [placement];
      });
    },
    draw(surface) {
      drawn = drawPanel(surface, panel, options);
    },
    pointer(event) {
      if (!drawn || (event.type === 'click' && event.button === 'middle')) {
        return false;
      }
      options.activate(panel);
      if (event.type === 'wheel') {
        panel.move(event.delta * WHEEL);
        return true;
      }
      const sort = drawn.sortAt(event.x, event.y);
      if (sort && event.button === 'left') {
        panel.sortBy(sort);
        return true;
      }
      const item = drawn.itemAt(event.y);
      const at = item ? panel.items.indexOf(item) : -1;
      if (at !== -1) {
        panel.move(at - panel.cursor);
        if (event.button === 'right') {
          panel.mark();
        } else if (event.clicks === 2) {
          options.open();
        }
      }
      return true;
    },
  };
}

/** What a footer takes of `available` columns: never more, whatever it says. */
function columnsOf(footer: PanelFooter, available: number, failed: (error: unknown) => void): number {
  try {
    const wanted = Math.floor(footer.width(available));
    return wanted > 0 ? Math.min(wanted, available) : 0;
  } catch (error) {
    failed(error);
    return 0;
  }
}

function drawPanel(surface: Surface, panel: Panel, options: PanelViewOptions): Drawn {
  const { theme, measure, format } = options;
  const title = options.title(panel);
  const active = panel === options.active();
  const { width, height } = surface;
  const inner = width - 2;
  const list = Math.max(0, height - 5);
  const shown = columnsFor(inner);
  const nameWidth = inner - shown.reduce((sum, column) => sum + column.width + 1, 0);
  const frame = active ? theme.frameActive : theme.frame;

  surface.fill(0, 0, width, height, theme.text);
  surface.frame(0, 0, width, height, frame);
  const caption = ` ${cut(title, inner - 4, measure, 'start')} `;
  surface.text(Math.floor((width - measure(caption)) / 2), 0, caption, active ? theme.titleActive : theme.title);

  /** The cells of one row, with the lines between the columns. */
  const row = (y: number, name: string, values: readonly string[], style = theme.text, line = theme.separator) => {
    surface.fill(1, y, inner, 1, style);
    surface.text(1, y, cut(name, nameWidth, measure, 'end'), style);
    let x = 1 + nameWidth;
    for (const [i, column] of shown.entries()) {
      const value = values[i] ?? '';
      surface.text(x, y, '│', line);
      surface.text(x + 1 + (column.right ? column.width - value.length : 0), y, value, style);
      x += column.width + 1;
    }
  };

  // The arrow tells which way the values run down the list.
  const { key, reversed } = panel.sort;
  const arrow = (key === 'name' || key === 'extension') === reversed ? '↓' : '↑';
  const own = shown.some((column) => column.arrow && column.sort === key);
  row(
    1,
    own ? 'Name' : `${SORT_TITLES[key]} ${arrow}`,
    shown.map((column) => (column.arrow && column.sort === key ? `${column.title} ${arrow}` : column.title)),
    theme.separator,
  );
  const top = panel.scroll(list);
  for (let i = 0; i < list; i++) {
    const item = panel.items[top + i];
    const current = active && item !== undefined && top + i === panel.cursor;
    const marked = item !== undefined && panel.marked.has(item.name);
    // A mark shows over the color of the group.
    const plain = marked ? theme.marked : theme[(item && groupOf(item)) ?? 'text'];
    const lit = marked ? theme.cursorMarked : theme.cursor;
    row(
      2 + i,
      item?.name ?? '',
      shown.map((column) => (item ? column.value(item, format) : '')),
      current ? lit : plain,
      current ? theme.cursor : theme.separator,
    );
  }

  if (height >= 5) {
    surface.text(0, height - 3, `╟${'─'.repeat(inner)}╢`, frame);
    let x = 1 + nameWidth;
    for (const column of shown) {
      surface.text(x, height - 3, '┴', frame);
      x += column.width + 1;
    }
    const info = panel.error ?? (panel.marked.size ? total(panel, format) : (panel.items[panel.cursor]?.name ?? ''));
    const style = panel.error || panel.marked.size ? theme.marked : theme.text;
    surface.text(1, height - 2, cut(info, inner, measure, 'end'), style);
  }

  const rows = panel.items.slice(top, top + list);
  // The titles as drawn, without the lines between them.
  let end = 1 + nameWidth;
  const titles = [
    {
      start: 1,
      end,
      sort: 'name' as const,
    },
    ...shown.map((column) => {
      const start = end + 1;
      end = start + column.width;
      return {
        start,
        end,
        sort: column.sort,
      };
    }),
  ];
  return {
    itemAt: (y) => rows[y - 2],
    sortAt: (x, y) => (y === 1 ? titles.find((column) => x >= column.start && x < column.end)?.sort : undefined),
  };
}

/** How many are marked, and how much their files hold together. */
function total({ items, marked }: Panel, format: Format): string {
  const bytes = items.reduce((sum, item) => sum + (marked.has(item.name) && !item.directory ? (item.size ?? 0) : 0), 0);
  return `Selected: ${marked.size}, ${format.size(bytes, Number.MAX_SAFE_INTEGER)} bytes`;
}

function columnsFor(inner: number): readonly Column[] {
  let left = inner - NAME;
  return COLUMNS.filter((column) => {
    left -= column.width + 1;
    return left >= 0;
  });
}

const segmenter = new Intl.Segmenter();

/** Shortens a text to `width` columns, with `~` where it was cut: the end of a name, the start of a path. */
function cut(text: string, width: number, measure: (text: string) => number, from: 'start' | 'end'): string {
  if (measure(text) <= width) {
    return text;
  }
  const written = Array.from(segmenter.segment(text), ({ segment }) => segment);
  const graphemes = from === 'start' ? written.toReversed() : written;
  const kept: string[] = [];
  let used = 1;
  for (const grapheme of graphemes) {
    used += measure(grapheme);
    if (used > width) {
      break;
    }
    kept.push(grapheme);
  }
  return from === 'start' ? `~${kept.toReversed().join('')}` : `${kept.join('')}~`;
}
