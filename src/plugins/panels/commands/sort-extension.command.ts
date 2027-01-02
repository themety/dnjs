import type { CommandDefinition } from 'dnjs-app/app';
import type { PanelPair } from '../pair.ts';

export const sortExtensionCommand: CommandDefinition<PanelPair> = {
  id: 'panel.sortExtension',
  run: ({ active }) => active.sortBy('extension'),
};
