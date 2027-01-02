import type { App } from 'dnjs-app/app';
import type { CommandLine } from '../command-line.ts';
import { nextCommand } from './next.command.ts';
import { previousCommand } from './previous.command.ts';
import { runCommand } from './run.command.ts';
import { toggleCommand } from './toggle.command.ts';

const commands = [runCommand, toggleCommand, previousCommand, nextCommand];

export function registerCommands(registry: App['commands'], commandLine: CommandLine): void {
  for (const { id, run } of commands) {
    registry.register(id, () => run(commandLine));
  }
}
