import type { InputService } from 'dnjs-app/plugins/input/contract';
import { copyCommand } from './copy.command.ts';
import { createDirectoryCommand } from './create-directory.command.ts';
import { deleteCommand } from './delete.command.ts';
import { moveCommand } from './move.command.ts';
import type { Services } from './utils/services.ts';

export function registerCommands(input: InputService, services: Services): void {
  input.command(copyCommand, services);
  input.command(createDirectoryCommand, services);
  input.command(deleteCommand, services);
  input.command(moveCommand, services);
}
