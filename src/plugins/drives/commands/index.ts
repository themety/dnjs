import type { InputService } from 'dnjs-app/plugins/input/contract';
import { chooseLeftCommand } from './choose-left.command.ts';
import { chooseRightCommand } from './choose-right.command.ts';
import type { DriveTarget } from './utils/drive-target.ts';

export function registerCommands(input: InputService, target: DriveTarget): void {
  input.command(chooseLeftCommand, target);
  input.command(chooseRightCommand, target);
}
