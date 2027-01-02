import type { App } from 'dnjs-app/app';
import { copyCommand } from './copy.command.ts';
import { createDirectoryCommand } from './create-directory.command.ts';
import { deleteCommand } from './delete.command.ts';
import { moveCommand } from './move.command.ts';
import type { Services } from './utils/services.ts';

const commands = [copyCommand, createDirectoryCommand, deleteCommand, moveCommand];

export function registerCommands(registry: App['commands'], services: Services): void {
  for (const { id, run } of commands) {
    registry.register(id, () => run(services));
  }
}
