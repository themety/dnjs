import type { CommandDefinition } from 'dnjs-app/app';
import type { PanelPair } from '../pair.ts';

export const openCommand: CommandDefinition<PanelPair> = {
  id: 'panel.open',
  run: ({ active }) => active.open(),
};
