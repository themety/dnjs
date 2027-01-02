import type { MenuRegistry } from 'dnjs-app/plugins/menu/contract';

export function registerMenu(menu: MenuRegistry): void {
  menu.add({
    parent: 'file',
    label: 'Copy...',
    letter: 'C',
    command: 'file.copy',
    group: 1,
    order: 30,
  });
  menu.add({
    parent: 'file',
    label: 'Rename/Move...',
    letter: 'R',
    command: 'file.move',
    group: 1,
    order: 40,
  });
  menu.add({
    parent: 'file',
    label: 'Delete',
    letter: 'D',
    command: 'file.delete',
    group: 1,
    order: 50,
  });
}
