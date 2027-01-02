import type { CommandDefinition } from 'dnjs-app/app';
import type { PanelPair } from '../pair.ts';

export const downCommand: CommandDefinition<PanelPair> = {
  id: 'panel.down',
  run: ({ active }) => active.move(1),
};
