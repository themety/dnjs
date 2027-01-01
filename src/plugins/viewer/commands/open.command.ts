import type { CommandDefinition } from 'dnjs-app/plugins/input/contract';
import type { Viewer } from '../viewer.ts';

export const openCommand: CommandDefinition<Viewer> = {
  id: 'viewer.open',
  contexts: ['panel'],
  keys: ['f3'],
  label: 'View',
  run: (viewer) => viewer.open(),
};
