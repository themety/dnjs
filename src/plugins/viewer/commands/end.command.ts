import type { CommandDefinition } from 'dnjs-app/plugins/input/contract';
import type { Viewer } from '../viewer.ts';

export const endCommand: CommandDefinition<Viewer> = {
  id: 'viewer.end',
  contexts: ['viewer'],
  keys: ['end'],
  run: (viewer) => viewer.toEnd(),
};
