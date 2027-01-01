import type { CommandDefinition } from 'dnjs-app/plugins/input/contract';
import type { CommandLine } from '../command-line.ts';

export const toggleCommand: CommandDefinition<CommandLine> = {
  id: 'console.toggle',
  contexts: ['commandLine'],
  keys: ['ctrl+o'],
  run: (commandLine) => commandLine.toggle(),
};
