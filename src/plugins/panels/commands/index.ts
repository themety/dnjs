import type { InputService } from 'dnjs-app/plugins/input/contract';
import type { PanelPair } from '../pair.ts';
import { downCommand } from './down.command.ts';
import { firstCommand } from './first.command.ts';
import { lastCommand } from './last.command.ts';
import { markCommand } from './mark.command.ts';
import { openCommand } from './open.command.ts';
import { pageDownCommand } from './page-down.command.ts';
import { pageUpCommand } from './page-up.command.ts';
import { parentCommand } from './parent.command.ts';
import { refreshCommand } from './refresh.command.ts';
import { sortDateCommand } from './sort-date.command.ts';
import { sortExtensionCommand } from './sort-extension.command.ts';
import { sortNameCommand } from './sort-name.command.ts';
import { sortSizeCommand } from './sort-size.command.ts';
import { switchCommand } from './switch.command.ts';
import { upCommand } from './up.command.ts';

const commands = [
  upCommand,
  downCommand,
  pageUpCommand,
  pageDownCommand,
  firstCommand,
  lastCommand,
  openCommand,
  parentCommand,
  switchCommand,
  refreshCommand,
  markCommand,
  sortNameCommand,
  sortExtensionCommand,
  sortDateCommand,
  sortSizeCommand,
];

export function registerCommands(input: InputService, pair: PanelPair): void {
  for (const command of commands) {
    input.command(command, pair);
  }
}
