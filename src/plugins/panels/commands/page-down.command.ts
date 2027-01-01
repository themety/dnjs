import type { CommandDefinition } from 'dnjs/plugins/input/contract';
import type { PanelPair } from '../pair.ts';

export const pageDownCommand: CommandDefinition<PanelPair> = {
  id: 'panel.pageDown',
  contexts: ['panel'],
  keys: ['pageDown'],
  run: ({ active }) => active.page(1),
};
