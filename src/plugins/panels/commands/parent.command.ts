import type { CommandDefinition } from 'dnjs-app/app';
import type { PanelPair } from '../pair.ts';

export const parentCommand: CommandDefinition<PanelPair> = {
  id: 'panel.parent',
  run: ({ active }) => active.leave(),
};
