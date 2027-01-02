import type { CommandDefinition } from 'dnjs-app/app';
import type { PanelPair } from '../pair.ts';

export const pageDownCommand: CommandDefinition<PanelPair> = {
  id: 'panel.pageDown',
  run: ({ active }) => active.page(1),
};
