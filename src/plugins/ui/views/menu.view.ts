// The menu while it is in use, over a screen that takes no pointer: the bar, and the menus dropped down from
// it, `TMenuBox` of Dos Navigator.
import type { InputService } from 'dnjs-app/plugins/input/contract';
import type { MenuEntry, Submenu } from 'dnjs-app/plugins/menu/contract';
import type { Placement, Surface, Theme, View, Widget } from '../contract.ts';
import type { Menu } from '../menu-control.ts';
import { keyName } from './key-bar.view.ts';
import { drawMenuBar, drawTitle, slotAt, slots } from './menu-bar.view.ts';
import { withShadow } from './shadow.view.ts';

/** What marks an entry that opens a menu. */
const SUBMENU = '►';

/** What stands at the right of an entry. */
type Hint = (entry: MenuEntry) => string;

export function createMenuView(menu: Menu, input: InputService, theme: Theme): View {
  const hint: Hint = (entry) => {
    if ('id' in entry) {
      return SUBMENU;
    }
    // As Dos Navigator writes a key.
    const [key] = input.keys(entry.command);
    return key === undefined ? '' : keyName(key).replaceAll('+', '-');
  };
  /** As last drawn. */
  let placed: readonly Placement[] = [];
  return {
    area: 'full',
    context: 'menu',
    draw: (surface) => drawMenuBar(surface, menu, theme),
    layout(size) {
      placed = boxes(menu, hint, theme, size);
      return placed.map((placement) => withShadow(placement, theme));
    },
    // What no box took comes here.
    pointer(event) {
      if (event.type === 'click' && event.button === 'left') {
        // A box under the shadow of a later one is not offered the click by the tree.
        const box = placed.findLast(
          ({ x, y, width, height }) => event.x >= x && event.x < x + width && event.y >= y && event.y < y + height,
        );
        if (box) {
          return (
            box.widget.pointer?.({
              ...event,
              x: event.x - box.x,
              y: event.y - box.y,
            }) ?? true
          );
        }
        const slot = slotAt(menu, event);
        if (slot) {
          menu.choose(slot.entry, 0);
        } else if (menu.path.length || event.y !== 0) {
          menu.close();
        }
      }
      return true;
    },
  };
}

/**
 * A menu of the bar drops from under its name, a submenu from under its entry, two columns in; one that does
 * not fit there moves left or up.
 */
function boxes(menu: Menu, hint: Hint, theme: Theme, size: Pick<Surface, 'width' | 'height'>): Placement[] {
  const placed: Placement[] = [];
  menu.path.forEach((submenu, depth) => {
    const above = placed.at(-1);
    const parent = menu.path[depth - 1];
    const slot = slots(menu).find(({ entry }) => entry === submenu);
    const width = widthOf(menu.entries(submenu.id), hint);
    const height = rowsOf(menu.entries(submenu.id)).length + 2;
    // Lines take rows too.
    const line = parent ? rowsOf(menu.entries(parent.id)).indexOf(submenu) : 0;
    const x = above ? above.x + 2 : (slot?.start ?? 1) - 1;
    const y = above ? above.y + line + 2 : 1;
    placed.push({
      widget: createBox(menu, submenu, depth + 1, hint, theme),
      x: Math.min(x, size.width - width),
      y: Math.min(y, size.height - height),
      width,
      height,
    });
  });
  return placed;
}

/** `depth` menus are open down to this one. */
function createBox(menu: Menu, { id }: Submenu, depth: number, hint: Hint, theme: Theme): Widget {
  return {
    draw: (surface) => drawBox(surface, rowsOf(menu.entries(id)), menu.highlighted(id), hint, theme),
    pointer(event) {
      const entries = menu.entries(id);
      const entry = rowsOf(entries)[event.y - 1];
      // The blank column and the line of the frame at either side are not the entry.
      if (event.type === 'click' && event.button === 'left' && entry && event.x >= 2) {
        if (event.x < widthOf(entries, hint) - 2) {
          menu.choose(entry, depth);
        }
      }
      return true;
    },
  };
}

/** The entries with `undefined` for the line between two groups. */
function rowsOf(entries: readonly MenuEntry[]): (MenuEntry | undefined)[] {
  return entries.flatMap((entry, at) => (at && entries[at - 1]?.group !== entry.group ? [undefined, entry] : [entry]));
}

/** As Dos Navigator sizes it: the name, six columns around it, and what stands at the right with two more. */
function widthOf(entries: readonly MenuEntry[], hint: Hint): number {
  return Math.max(
    10,
    ...entries.map((entry) => {
      const right = hint(entry);
      return entry.label.length + 6 + ('id' in entry ? 3 : right.length && right.length + 2);
    }),
  );
}

function drawBox(
  surface: Surface,
  rows: readonly (MenuEntry | undefined)[],
  highlighted: MenuEntry | undefined,
  hint: Hint,
  theme: Theme,
): void {
  const { width, height } = surface;
  const line = '─'.repeat(width - 4);
  surface.fill(0, 0, width, height, theme.bar);
  surface.text(1, 0, `┌${line}┐`, theme.bar);
  rows.forEach((entry, at) => {
    const y = at + 1;
    if (!entry) {
      surface.text(1, y, `├${line}┤`, theme.bar);
      return;
    }
    const chosen = entry === highlighted;
    const style = chosen ? theme.barSelected : theme.bar;
    surface.text(1, y, '│', theme.bar);
    surface.fill(2, y, width - 4, 1, style);
    surface.text(width - 2, y, '│', theme.bar);
    drawTitle(surface, 3, y, entry, style, chosen ? theme.barSelectedKey : theme.barKey);
    const right = hint(entry);
    // The mark of a menu stands one column further in than a key ends.
    surface.text(width - ('id' in entry ? 4 : 3 + right.length), y, right, style);
  });
  surface.text(1, height - 1, `└${line}┘`, theme.bar);
}
