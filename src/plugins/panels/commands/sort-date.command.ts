import type { CommandDefinition } from 'dnjs-app/plugins/input/contract';
import type { PanelPair } from '../pair.ts';

export const sortDateCommand: CommandDefinition<PanelPair> = {
  id: 'panel.sortDate',
  contexts: ['panel'],
  keys: ['ctrl+f5'],
  run: ({ active }) => active.sortBy('date'),
};
