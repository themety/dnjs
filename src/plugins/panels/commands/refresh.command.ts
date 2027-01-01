import type { CommandDefinition } from 'dnjs-app/plugins/input/contract';
import type { PanelPair } from '../pair.ts';

export const refreshCommand: CommandDefinition<PanelPair> = {
  id: 'panel.refresh',
  contexts: ['panel'],
  keys: ['ctrl+r'],
  run: ({ refresh }) => refresh(),
};
