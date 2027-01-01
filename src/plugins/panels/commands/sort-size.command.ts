import type { CommandDefinition } from 'dnjs-app/plugins/input/contract';
import type { PanelPair } from '../pair.ts';

export const sortSizeCommand: CommandDefinition<PanelPair> = {
  id: 'panel.sortSize',
  contexts: ['panel'],
  keys: ['ctrl+f6'],
  run: ({ active }) => active.sortBy('size'),
};
