import type { InputService } from 'dnjs-app/plugins/input/contract';
import type { Viewer } from '../viewer.ts';
import { closeCommand } from './close.command.ts';
import { downCommand } from './down.command.ts';
import { endCommand } from './end.command.ts';
import { leftCommand } from './left.command.ts';
import { openCommand } from './open.command.ts';
import { pageDownCommand } from './page-down.command.ts';
import { pageUpCommand } from './page-up.command.ts';
import { rightCommand } from './right.command.ts';
import { startCommand } from './start.command.ts';
import { upCommand } from './up.command.ts';

const commands = [
  openCommand,
  closeCommand,
  upCommand,
  downCommand,
  pageUpCommand,
  pageDownCommand,
  startCommand,
  endCommand,
  leftCommand,
  rightCommand,
];

export function registerCommands(input: InputService, viewer: Viewer): void {
  for (const command of commands) {
    input.command(command, viewer);
  }
}
