import type { CommandDefinition } from 'dnjs/plugins/input/contract';
import type { PanelPair } from '../pair.ts';

export const lastCommand: CommandDefinition<PanelPair> = {
  id: 'panel.last',
  contexts: ['panel'],
  keys: ['end'],
  run: ({ active }) => active.move(Infinity),
};
