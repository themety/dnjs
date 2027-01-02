import type { MenuRegistry } from 'dnjs-app/plugins/menu/contract';

export function registerMenu(menu: MenuRegistry): void {
  menu.add({
    parent: 'file',
    label: 'Edit',
    letter: 'E',
    command: 'editor.open',
    group: 1,
    order: 20,
  });
}
