import type { CommandDefinition } from 'dnjs-app/plugins/input/contract';
import type { CommandLine } from '../command-line.ts';

export const nextCommand: CommandDefinition<CommandLine> = {
  id: 'console.next',
  contexts: ['commandLine'],
  keys: ['ctrl+x'],
  run: (commandLine) => commandLine.walk(1),
};
