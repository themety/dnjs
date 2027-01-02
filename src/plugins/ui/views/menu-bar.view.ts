// The row with the names of the menus, `TMenuBar` of Dos Navigator. It is seen only while the menu is in use,
// but a click on its place calls it at any time, as in Dos Navigator with its menu hidden.
import type { Style } from 'dnjs-app/plugins/pi-terminal/contract';
import type { MenuEntry } from 'dnjs-app/plugins/menu/contract';
import type { Surface, Theme, View } from '../contract.ts';
import type { Menu } from '../menu-control.ts';

/** The columns of a menu in the row, with the space on both its sides; `end` excluded. */
export interface Slot {
  readonly entry: MenuEntry;
  readonly start: number;
  readonly end: number;
}

/** What takes the clicks on the top row while the menu is not in use. */
export function createTopRowView(menu: Menu): View {
  return {
    area: 'top',
    context: 'global',
    pointer(event) {
      if (event.type !== 'click' || event.button !== 'left') {
        return false;
      }
      const slot = slotAt(menu, event);
      if (slot) {
        menu.choose(slot.entry, 0);
      } else {
        menu.activate();
      }
      return true;
    },
  };
}

export function slots(menu: Menu): readonly Slot[] {
  let start = 1;
  return menu.entries().map((entry) => {
    const slot = {
      entry,
      start,
      end: start + entry.label.length + 2,
    };
    start = slot.end;
    return slot;
  });
}

export function slotAt(menu: Menu, { x, y }: { readonly x: number; readonly y: number }): Slot | undefined {
  return y === 0 ? slots(menu).find(({ start, end }) => x >= start && x < end) : undefined;
}

export function drawMenuBar(surface: Surface, menu: Menu, theme: Theme): void {
  const highlighted = menu.highlighted();
  surface.fill(0, 0, surface.width, 1, theme.bar);
  for (const { entry, start, end } of slots(menu)) {
    const chosen = entry === highlighted;
    const style = chosen ? theme.barSelected : theme.bar;
    surface.fill(start, 0, end - start, 1, style);
    drawTitle(surface, start + 1, 0, entry, style, chosen ? theme.barSelectedKey : theme.barKey);
  }
}

/** Writes a name with its letter in the `hot` style. */
export function drawTitle(
  surface: Surface,
  x: number,
  y: number,
  { label, letter }: MenuEntry,
  style: Style,
  hot: Style,
): void {
  const from = label.indexOf(letter);
  surface.text(x, y, label, style, [
    {
      from,
      to: from + letter.length,
      style: hot,
    },
  ]);
}
