import type { CommandDefinition } from 'dnjs-app/plugins/input/contract';
import type { Viewer } from '../viewer.ts';

export const rightCommand: CommandDefinition<Viewer> = {
  id: 'viewer.right',
  contexts: ['viewer'],
  keys: ['right'],
  run: (viewer) => viewer.pan(1),
};
