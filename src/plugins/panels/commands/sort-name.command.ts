import type { CommandDefinition } from 'dnjs-app/app';
import type { PanelPair } from '../pair.ts';

export const sortNameCommand: CommandDefinition<PanelPair> = {
  id: 'panel.sortName',
  run: ({ active }) => active.sortBy('name'),
};
