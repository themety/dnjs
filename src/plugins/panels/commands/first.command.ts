import type { CommandDefinition } from 'dnjs-app/plugins/input/contract';
import type { PanelPair } from '../pair.ts';

export const firstCommand: CommandDefinition<PanelPair> = {
  id: 'panel.first',
  contexts: ['panel'],
  keys: ['home'],
  run: ({ active }) => active.move(-Infinity),
};
