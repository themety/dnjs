import type { CommandDefinition } from 'dnjs-app/plugins/input/contract';
import type { Viewer } from '../viewer.ts';

export const closeCommand: CommandDefinition<Viewer> = {
  id: 'viewer.close',
  contexts: ['viewer'],
  keys: ['f3', 'f10', 'escape'],
  label: 'Close',
  run: (viewer) => viewer.close(),
};
