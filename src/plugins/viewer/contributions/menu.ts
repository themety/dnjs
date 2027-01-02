import type { MenuRegistry } from 'dnjs-app/plugins/menu/contract';

export function registerMenu(menu: MenuRegistry): void {
  menu.add({
    parent: 'file',
    label: 'View',
    letter: 'V',
    command: 'viewer.open',
    group: 1,
    order: 10,
  });
}
