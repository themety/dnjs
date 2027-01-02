import type { MenuRegistry } from 'dnjs-app/plugins/menu/contract';

/** The menus of the bar: plugins add their entries to them, so none of those plugins owns one. */
export function registerMenu(menu: MenuRegistry): void {
  menu.add({
    id: 'file',
    label: 'File',
    letter: 'F',
    group: 1,
    order: 10,
  });
}
