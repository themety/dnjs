import type { CommandDefinition } from 'dnjs/plugins/input/contract';
import type { CommandLine } from '../command-line.ts';

export const runCommand: CommandDefinition<CommandLine> = {
  id: 'console.run',
  contexts: [],
  keys: [],
  run: (commandLine) => commandLine.run(),
};
