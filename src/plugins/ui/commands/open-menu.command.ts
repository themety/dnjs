import type { CommandDefinition } from 'dnjs-app/app';
import type { Menu } from '../menu-control.ts';

export const openCommand: CommandDefinition<Menu> = {
  id: 'menu.open',
  run: (menu) => menu.activate(),
};
