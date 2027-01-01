import type { CommandDefinition } from 'dnjs-app/plugins/input/contract';
import type { PanelPair } from '../pair.ts';

export const pageUpCommand: CommandDefinition<PanelPair> = {
  id: 'panel.pageUp',
  contexts: ['panel'],
  keys: ['pageUp'],
  run: ({ active }) => active.page(-1),
};
