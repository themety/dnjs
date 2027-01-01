import type { CommandDefinition } from 'dnjs-app/plugins/input/contract';
import type { Viewer } from '../viewer.ts';

export const leftCommand: CommandDefinition<Viewer> = {
  id: 'viewer.left',
  contexts: ['viewer'],
  keys: ['left'],
  run: (viewer) => viewer.pan(-1),
};
