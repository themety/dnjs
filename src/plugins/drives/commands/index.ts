import type { App } from 'dnjs-app/app';
import { chooseLeftCommand } from './choose-left.command.ts';
import { chooseRightCommand } from './choose-right.command.ts';
import type { DriveTarget } from './utils/drive-target.ts';

const commands = [chooseLeftCommand, chooseRightCommand];

export function registerCommands(registry: App['commands'], target: DriveTarget): void {
  for (const { id, run } of commands) {
    registry.register(id, () => run(target));
  }
}
