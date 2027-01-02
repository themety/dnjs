import type { CommandDefinition } from 'dnjs-app/app';
import type { PanelPair } from '../pair.ts';

export const sortSizeCommand: CommandDefinition<PanelPair> = {
  id: 'panel.sortSize',
  run: ({ active }) => active.sortBy('size'),
};
