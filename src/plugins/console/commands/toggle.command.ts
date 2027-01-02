import type { CommandDefinition } from 'dnjs-app/app';
import type { CommandLine } from '../command-line.ts';

export const toggleCommand: CommandDefinition<CommandLine> = {
  id: 'console.toggle',
  run: (commandLine) => commandLine.toggle(),
};
