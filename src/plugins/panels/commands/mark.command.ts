import type { CommandDefinition } from 'dnjs-app/app';
import type { PanelPair } from '../pair.ts';

export const markCommand: CommandDefinition<PanelPair> = {
  id: 'panel.mark',
  run: ({ active }) => {
    active.mark();
    active.move(1);
  },
};
