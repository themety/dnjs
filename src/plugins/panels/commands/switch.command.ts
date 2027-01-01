import type { CommandDefinition } from 'dnjs-app/plugins/input/contract';
import type { PanelPair } from '../pair.ts';

export const switchCommand: CommandDefinition<PanelPair> = {
  id: 'panel.switch',
  contexts: ['panel'],
  keys: ['tab'],
  run: ({ other, activate }) => activate(other),
};
