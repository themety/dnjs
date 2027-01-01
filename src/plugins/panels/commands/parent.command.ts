import type { CommandDefinition } from 'dnjs-app/plugins/input/contract';
import type { PanelPair } from '../pair.ts';

export const parentCommand: CommandDefinition<PanelPair> = {
  id: 'panel.parent',
  contexts: ['panel'],
  // With a command line, it takes Backspace while there is something to erase.
  keys: ['ctrl+pageUp', 'backspace'],
  run: ({ active }) => active.leave(),
};
