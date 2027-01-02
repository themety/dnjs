import type { App } from 'dnjs-app/app';
import type { Menu } from '../menu-control.ts';
import { openCommand } from './open-menu.command.ts';
import { quitCommand } from './quit.command.ts';

export function registerCommands(commands: App['commands'], app: Pick<App, 'exit'>, menu: Menu): void {
  commands.register(quitCommand.id, () => quitCommand.run(app));
  commands.register(openCommand.id, () => openCommand.run(menu));
}
