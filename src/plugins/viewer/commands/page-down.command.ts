import type { CommandDefinition } from 'dnjs-app/plugins/input/contract';
import type { Viewer } from '../viewer.ts';

export const pageDownCommand: CommandDefinition<Viewer> = {
  id: 'viewer.pageDown',
  contexts: ['viewer'],
  keys: ['pageDown'],
  run: (viewer) => viewer.page(1),
};
