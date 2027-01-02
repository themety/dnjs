import type { CommandDefinition } from 'dnjs-app/app';
import type { CommandLine } from '../command-line.ts';

export const nextCommand: CommandDefinition<CommandLine> = {
  id: 'console.next',
  run: (commandLine) => commandLine.walk(1),
};
