import type { CommandDefinition } from 'dnjs-app/plugins/input/contract';
import type { Viewer } from '../viewer.ts';

export const upCommand: CommandDefinition<Viewer> = {
  id: 'viewer.up',
  contexts: ['viewer'],
  keys: ['up'],
  run: (viewer) => viewer.move(-1),
};
