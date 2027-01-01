import type { CommandDefinition } from 'dnjs/plugins/input/contract';
import type { PanelPair } from '../pair.ts';

export const upCommand: CommandDefinition<PanelPair> = {
  id: 'panel.up',
  contexts: ['panel'],
  keys: ['up'],
  run: ({ active }) => active.move(-1),
};
