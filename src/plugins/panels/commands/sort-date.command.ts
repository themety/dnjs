import type { CommandDefinition } from 'dnjs-app/app';
import type { PanelPair } from '../pair.ts';

export const sortDateCommand: CommandDefinition<PanelPair> = {
  id: 'panel.sortDate',
  run: ({ active }) => active.sortBy('date'),
};
