import type { CommandDefinition } from 'dnjs/plugins/input/contract';
import type { PanelPair } from '../pair.ts';

export const downCommand: CommandDefinition<PanelPair> = {
  id: 'panel.down',
  contexts: ['panel'],
  keys: ['down'],
  run: ({ active }) => active.move(1),
};
