import type { CommandDefinition } from 'dnjs-app/plugins/input/contract';
import type { CommandLine } from '../command-line.ts';

export const previousCommand: CommandDefinition<CommandLine> = {
  id: 'console.previous',
  contexts: ['commandLine'],
  keys: ['ctrl+e'],
  run: (commandLine) => commandLine.walk(-1),
};
