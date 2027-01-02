import type { CommandDefinition } from 'dnjs-app/app';
import type { PanelPair } from '../pair.ts';

export const refreshCommand: CommandDefinition<PanelPair> = {
  id: 'panel.refresh',
  run: ({ refresh }) => refresh(),
};
