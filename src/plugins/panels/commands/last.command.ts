import type { CommandDefinition } from 'dnjs-app/app';
import type { PanelPair } from '../pair.ts';

export const lastCommand: CommandDefinition<PanelPair> = {
  id: 'panel.last',
  run: ({ active }) => active.move(Infinity),
};
