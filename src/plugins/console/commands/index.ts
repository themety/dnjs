import type { InputService } from 'dnjs-app/plugins/input/contract';
import type { CommandLine } from '../command-line.ts';
import { nextCommand } from './next.command.ts';
import { previousCommand } from './previous.command.ts';
import { runCommand } from './run.command.ts';
import { toggleCommand } from './toggle.command.ts';

export function registerCommands(input: InputService, commandLine: CommandLine): void {
  input.command(runCommand, commandLine);
  input.command(toggleCommand, commandLine);
  input.command(previousCommand, commandLine);
  input.command(nextCommand, commandLine);
}
