import type { MenuRegistry } from 'dnjs-app/plugins/menu/contract';

export function registerMenu(menu: MenuRegistry): void {
  menu.add({
    parent: 'file',
    label: 'Exit',
    letter: 'x',
    command: 'app.quit',
    group: 2,
    order: 10,
  });
}
