import type { CommandDefinition } from 'dnjs-app/app';
import type { PanelPair } from '../pair.ts';

export const pageUpCommand: CommandDefinition<PanelPair> = {
  id: 'panel.pageUp',
  run: ({ active }) => active.page(-1),
};
