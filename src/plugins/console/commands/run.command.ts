import type { CommandDefinition } from 'dnjs-app/app';
import type { CommandLine } from '../command-line.ts';

export const runCommand: CommandDefinition<CommandLine> = {
  id: 'console.run',
  run: (commandLine) => commandLine.run(),
};
