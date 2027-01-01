import type { CommandDefinition } from 'dnjs-app/plugins/input/contract';
import type { PanelPair } from '../pair.ts';

export const openCommand: CommandDefinition<PanelPair> = {
  id: 'panel.open',
  contexts: ['panel'],
  keys: ['enter'],
  run: ({ active }) => active.open(),
};
