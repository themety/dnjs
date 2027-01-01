import type { CommandDefinition } from 'dnjs-app/plugins/input/contract';
import type { PanelPair } from '../pair.ts';

export const sortExtensionCommand: CommandDefinition<PanelPair> = {
  id: 'panel.sortExtension',
  contexts: ['panel'],
  keys: ['ctrl+f4'],
  run: ({ active }) => active.sortBy('extension'),
};
