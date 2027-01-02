import type { CommandDefinition } from 'dnjs-app/app';
import type { CommandLine } from '../command-line.ts';

export const previousCommand: CommandDefinition<CommandLine> = {
  id: 'console.previous',
  run: (commandLine) => commandLine.walk(-1),
};
