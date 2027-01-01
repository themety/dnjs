import type { CommandDefinition } from 'dnjs-app/plugins/input/contract';
import type { Viewer } from '../viewer.ts';

export const pageUpCommand: CommandDefinition<Viewer> = {
  id: 'viewer.pageUp',
  contexts: ['viewer'],
  keys: ['pageUp'],
  run: (viewer) => viewer.page(-1),
};
