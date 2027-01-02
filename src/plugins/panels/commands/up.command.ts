import type { CommandDefinition } from 'dnjs-app/app';
import type { PanelPair } from '../pair.ts';

export const upCommand: CommandDefinition<PanelPair> = {
  id: 'panel.up',
  run: ({ active }) => active.move(-1),
};
