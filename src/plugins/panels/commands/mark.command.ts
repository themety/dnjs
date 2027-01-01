import type { CommandDefinition } from 'dnjs-app/plugins/input/contract';
import type { PanelPair } from '../pair.ts';

export const markCommand: CommandDefinition<PanelPair> = {
  id: 'panel.mark',
  contexts: ['panel'],
  // Not every keyboard has Insert.
  keys: ['insert', 'ctrl+t'],
  run: ({ active }) => {
    active.mark();
    active.move(1);
  },
};
