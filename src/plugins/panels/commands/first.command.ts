import type { CommandDefinition } from 'dnjs-app/app';
import type { PanelPair } from '../pair.ts';

export const firstCommand: CommandDefinition<PanelPair> = {
  id: 'panel.first',
  run: ({ active }) => active.move(-Infinity),
};
