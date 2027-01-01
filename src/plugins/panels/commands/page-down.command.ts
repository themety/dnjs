import type { CommandDefinition } from 'dnjs-app/plugins/input/contract';
import type { PanelPair } from '../pair.ts';

export const pageDownCommand: CommandDefinition<PanelPair> = {
  id: 'panel.pageDown',
  contexts: ['panel'],
  keys: ['pageDown'],
  run: ({ active }) => active.page(1),
};
