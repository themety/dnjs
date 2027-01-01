import type { CommandDefinition } from 'dnjs-app/plugins/input/contract';
import type { PanelPair } from '../pair.ts';

export const sortNameCommand: CommandDefinition<PanelPair> = {
  id: 'panel.sortName',
  contexts: ['panel'],
  keys: ['ctrl+f3'],
  run: ({ active }) => active.sortBy('name'),
};
