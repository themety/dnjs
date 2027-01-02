import type { CommandDefinition } from 'dnjs-app/app';
import type { PanelPair } from '../pair.ts';

export const switchCommand: CommandDefinition<PanelPair> = {
  id: 'panel.switch',
  run: ({ other, activate }) => activate(other),
};
